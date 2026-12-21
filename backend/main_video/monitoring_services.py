import logging
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import ActivityEvent, LivePresence, Users
from .monitoring_serializers import ActivityEventReadSerializer, LivePresenceSerializer


STALE_PRESENCE_SECONDS = 90
ADMIN_MONITOR_GROUP = "monitor_admin"
logger = logging.getLogger(__name__)


def _clean_text(value, default=""):
    if value is None:
        return default
    return str(value)


def _clean_metadata(value):
    return value if isinstance(value, dict) else {}


def _clean_fk_id(value):
    if value in {None, ""}:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _resolve_target_ids(payload):
    return {
        "course_id": _clean_fk_id(payload.get("course_id")),
        "section_id": _clean_fk_id(payload.get("section_id")),
        "video_id": _clean_fk_id(payload.get("video_id")),
        "section_quiz_id": _clean_fk_id(payload.get("section_quiz_id")),
        "category_quiz_id": _clean_fk_id(payload.get("category_quiz_id")),
    }


def _normalize_presence_status(payload, event_type=None):
    if event_type in {"logout", "disconnect"}:
        return "offline"
    return _clean_text(payload.get("status"), default="online") or "online"


def _normalize_activity_type(payload, event_type=None):
    explicit = _clean_text(payload.get("activity_type"))
    if explicit:
        return explicit

    if event_type:
        if event_type.startswith("video_"):
            return "video"
        if "quiz" in event_type:
            return "quiz"
        if "assignment" in event_type:
            return "assignment"
        if event_type in {"page_enter", "page_leave"}:
            return "page"
        if event_type in {"login", "logout", "heartbeat", "disconnect"}:
            return "session"
    return "idle"


def _presence_defaults(user, payload, target_ids, event_type=None):
    return {
        "role_snapshot": user.role,
        "activity_type": _normalize_activity_type(payload, event_type=event_type),
        "status": _normalize_presence_status(payload, event_type=event_type),
        "page": _clean_text(payload.get("page")),
        "question_ref": _clean_text(payload.get("question_ref")),
        "current_second": payload.get("current_second"),
        "watch_percent": payload.get("watch_percent"),
        "score_percent": payload.get("score_percent"),
        "is_passed": payload.get("is_passed"),
        "metadata": _clean_metadata(payload.get("metadata")),
        "course_id": target_ids["course_id"],
        "section_id": target_ids["section_id"],
        "video_id": target_ids["video_id"],
        "section_quiz_id": target_ids["section_quiz_id"],
        "category_quiz_id": target_ids["category_quiz_id"],
    }


def _emit_monitor_message(message_type, payload):
    if not getattr(settings, "WEBSOCKETS_ENABLED", False):
        return

    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            ADMIN_MONITOR_GROUP,
            {
                "type": "monitor.message",
                "message_type": message_type,
                "payload": payload,
            },
        )
    except Exception as exc:
        logger.warning(
            "Monitoring realtime signal yuborilmadi: %s",
            exc,
            extra={"message_type": message_type},
        )


def _presence_payload(presence):
    return LivePresenceSerializer(presence).data


def _event_payload(event):
    return ActivityEventReadSerializer(event).data


def stale_presence_cutoff():
    return timezone.now() - timedelta(seconds=STALE_PRESENCE_SECONDS)


def live_presence_queryset():
    return LivePresence.objects.select_related(
        "user",
        "user__group",
        "course",
        "section",
        "video",
        "section_quiz",
        "section_quiz__section",
        "category_quiz",
    ).filter(is_online=True, last_seen_at__gte=stale_presence_cutoff())


@transaction.atomic
def upsert_presence(user: Users, payload: dict, event_type=None):
    payload = payload or {}
    target_ids = _resolve_target_ids(payload)
    client_session_id = _clean_text(payload.get("client_session_id"), default="default-session") or "default-session"
    tab_id = _clean_text(payload.get("tab_id"), default="default-tab") or "default-tab"
    defaults = _presence_defaults(user, payload, target_ids, event_type=event_type)

    presence, created = LivePresence.objects.get_or_create(
        user=user,
        client_session_id=client_session_id,
        tab_id=tab_id,
        defaults=defaults,
    )

    if not created:
        for field, value in defaults.items():
            setattr(presence, field, value)

    if event_type in {"logout", "disconnect"}:
        presence.is_online = False
        presence.closed_at = timezone.now()
    else:
        presence.is_online = True
        presence.closed_at = None

    presence.save()
    _emit_monitor_message("presence", _presence_payload(presence))
    return presence


@transaction.atomic
def record_activity(user: Users, event_type: str, payload=None, emit_presence=True):
    payload = payload or {}
    target_ids = _resolve_target_ids(payload)

    event = ActivityEvent.objects.create(
        user=user,
        role_snapshot=user.role,
        event_type=event_type,
        source=_clean_text(payload.get("source"), default="backend") or "backend",
        client_session_id=_clean_text(payload.get("client_session_id")),
        tab_id=_clean_text(payload.get("tab_id")),
        page=_clean_text(payload.get("page")),
        status=_normalize_presence_status(payload, event_type=event_type),
        question_ref=_clean_text(payload.get("question_ref")),
        current_second=payload.get("current_second"),
        watch_percent=payload.get("watch_percent"),
        score_percent=payload.get("score_percent"),
        is_passed=payload.get("is_passed"),
        metadata=_clean_metadata(payload.get("metadata")),
        course_id=target_ids["course_id"],
        section_id=target_ids["section_id"],
        video_id=target_ids["video_id"],
        section_quiz_id=target_ids["section_quiz_id"],
        category_quiz_id=target_ids["category_quiz_id"],
    )

    _emit_monitor_message("event", _event_payload(event))

    presence = None
    if emit_presence:
        presence = upsert_presence(user, payload, event_type=event_type)

    return event, presence


def mark_presence_offline(user: Users, client_session_id="", tab_id=""):
    qs = LivePresence.objects.filter(user=user, is_online=True)
    if client_session_id:
        qs = qs.filter(client_session_id=client_session_id)
    if tab_id:
        qs = qs.filter(tab_id=tab_id)

    for presence in qs:
        presence.is_online = False
        presence.status = "offline"
        presence.closed_at = timezone.now()
        presence.save(update_fields=["is_online", "status", "closed_at", "last_seen_at"])
        _emit_monitor_message("presence", _presence_payload(presence))


def build_recent_actions(user: Users, limit=10):
    qs = ActivityEvent.objects.select_related(
        "user",
        "user__group",
        "course",
        "section",
        "video",
        "section_quiz",
        "section_quiz__section",
        "category_quiz",
    ).filter(user=user).order_by("-created_at")[:limit]
    return ActivityEventReadSerializer(qs, many=True).data
