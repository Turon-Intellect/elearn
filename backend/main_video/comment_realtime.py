import logging

from django.conf import settings

from .serializers import CommentSerializer


logger = logging.getLogger(__name__)


def video_comment_group_name(video_id):
    return f"comments_video_{video_id}"


def serialize_comment(comment):
    return CommentSerializer(comment).data


def emit_comment_event(video_id, event_type, comment_payload):
    if not getattr(settings, "WEBSOCKETS_ENABLED", False):
        return

    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if not channel_layer:
        return

    try:
        async_to_sync(channel_layer.group_send)(
            video_comment_group_name(video_id),
            {
                "type": "comment.event",
                "event_type": event_type,
                "comment": comment_payload,
            },
        )
    except Exception as exc:
        logger.warning(
            "Comment realtime signal yuborilmadi: %s",
            exc,
            extra={"video_id": video_id, "event_type": event_type},
        )
