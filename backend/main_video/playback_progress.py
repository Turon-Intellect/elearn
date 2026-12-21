"""Validate contiguous video progress against server time and local media duration."""
import math
from functools import lru_cache
from pathlib import Path
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from .models import VideoPlaybackState, VideoProgress, Users


class PlaybackMetadataUnavailable(APIException):
    status_code = 503
    default_detail = "Video davomiyligini aniqlab bo‘lmadi. Fayl formati va ijrosini tekshiring."


@lru_cache(maxsize=256)
def _duration(path, signature):
    import cv2
    capture = cv2.VideoCapture(path)
    try:
        fps, frames = capture.get(cv2.CAP_PROP_FPS), capture.get(cv2.CAP_PROP_FRAME_COUNT)
        duration = frames / fps if fps > 0 else 0
        if not math.isfinite(duration) or duration <= 0:
            raise PlaybackMetadataUnavailable()
        return duration
    finally:
        capture.release()


def media_metadata(video):
    try:
        path = Path(video.video_file.path)
        stat = path.stat()
        signature = f"{stat.st_size}:{stat.st_mtime_ns}"
        return _duration(str(path), signature), signature
    except Exception as error:
        raise PlaybackMetadataUnavailable() from error


def state_payload(state, completed=False):
    return {"tracking_required": True, "video_id": state.video_id, "user_id": state.user_id,
        "duration_seconds": state.duration_seconds, "max_position_seconds": state.max_position_seconds,
        "position_seconds": state.position_seconds, "is_completed": completed, "saw_end": state.saw_end}


class Checkpoint(serializers.Serializer):
    position_seconds = serializers.FloatField(min_value=0)
    is_playing = serializers.BooleanField()
    ended = serializers.BooleanField(default=False)

    def validate_position_seconds(self, value):
        if not math.isfinite(value): raise serializers.ValidationError("Vaqt noto‘g‘ri.")
        return value


@transaction.atomic
def playback_checkpoint(user, video, data=None):
    if not video.check_video_access(user):
        raise PermissionDenied("Avval oldingi videoni to‘liq ko‘rib chiqing.")
    completed = VideoProgress.objects.filter(user=user, video=video, is_completed=True).exists()
    if user.role != "student":
        return {"tracking_required": False, "video_id": video.pk, "user_id": user.pk, "is_completed": completed}
    Users.objects.select_for_update().get(pk=user.pk)
    duration, signature = media_metadata(video)
    state, _ = VideoPlaybackState.objects.select_for_update().get_or_create(user=user, video=video,
        defaults={"duration_seconds": duration, "media_signature": signature})
    if state.media_signature != signature:
        state.duration_seconds, state.media_signature = duration, signature
        state.max_position_seconds = state.position_seconds = 0
        state.credit_seconds, state.is_playing, state.saw_end = 0.5, False, False
        state.last_tick_at = timezone.now()
        state.save()
    if data is not None and not completed:
        form = Checkpoint(data=data)
        form.is_valid(raise_exception=True)
        value = form.validated_data
        now = timezone.now()
        # Maximum supported playback speed is 2x. Credit cannot be multiplied by
        # flooding requests or concurrent tabs; idle/stale intervals are capped.
        elapsed = min(10, max(0, (now - state.last_tick_at).total_seconds()))
        credit = min(20, state.credit_seconds + (elapsed * 2 if state.is_playing else 0))
        position = value["position_seconds"]
        if position > duration + 1:
            raise ValidationError("Video vaqti haqiqiy davomiylikdan oshgan.")
        position = min(duration, position)
        advance = max(0, position - state.max_position_seconds)
        if advance > credit + 0.05:
            return {**state_payload(state), "checkpoint_rejected": True,
                    "detail": "Ko‘rilmagan qismga o‘tib bo‘lmaydi. Serverda saqlangan joydan davom eting."}
        state.credit_seconds = max(0, credit - advance)
        state.max_position_seconds = max(state.max_position_seconds, position)
        state.position_seconds = position
        state.is_playing = value["is_playing"] and not value["ended"]
        tolerance = min(0.5, duration * 0.01)
        state.saw_end = state.saw_end or (value["ended"] and state.max_position_seconds >= duration - tolerance)
        state.last_tick_at = now
        state.save()
    return state_payload(state, completed)


def require_complete_playback(user, video):
    if user.role != "student" or VideoProgress.objects.filter(user=user, video=video, is_completed=True).exists():
        return
    state = VideoPlaybackState.objects.filter(user=user, video=video, saw_end=True).first()
    if state:
        duration, signature = media_metadata(video)
        if state.media_signature == signature and state.max_position_seconds >= duration - min(0.5, duration * 0.01):
            return
    raise ValidationError("Keyingi darsni ochish uchun ushbu videoni oxirigacha ko‘ring. Ko‘rish jarayoni serverda saqlanadi.")
