import logging

from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from .models import ChatMessage, Users


logger = logging.getLogger(__name__)

CHAT_ADMINS_GROUP = "chat_admins"
CHAT_GLOBAL_GROUP = "chat_global"


def user_chat_group_name(user_id):
    return f"chat_user_{user_id}"


def _user_payload(user):
    if not user:
        return None
    return {
        "id": user.id,
        "hemis_id": user.hemis_id,
        "first_name": user.first_name or "",
        "last_name": user.last_name or "",
        "full_name": user.get_full_name().strip() or user.hemis_id,
        "role": user.role,
        "image": user.image,
    }


def serialize_chat_message(message):
    return {
        "id": message.id,
        "scope": message.scope,
        "is_broadcast": message.scope == ChatMessage.Scope.BROADCAST,
        "body": message.body,
        "sender": _user_payload(message.sender),
        "recipient_user": _user_payload(message.recipient_user),
        "recipient_user_id": message.recipient_user_id,
        "seen_by_admin": message.seen_by_admin,
        "seen_by_user": message.seen_by_user,
        "created_at": message.created_at.isoformat() if message.created_at else None,
        "updated_at": message.updated_at.isoformat() if message.updated_at else None,
    }


def serialize_chat_notification(message):
    if message.scope == ChatMessage.Scope.BROADCAST:
        title = "Yangi elon"
        thread_user_id = None
    elif message.scope == ChatMessage.Scope.TO_ADMIN:
        title = "Userdan yangi xabar"
        thread_user_id = message.sender_id
    else:
        title = "Admindan yangi xabar"
        thread_user_id = message.recipient_user_id

    return {
        "id": f"chat-notification-{message.id}",
        "message_id": message.id,
        "scope": message.scope,
        "title": title,
        "body_preview": (message.body or "")[:160],
        "sender": _user_payload(message.sender),
        "recipient_user_id": message.recipient_user_id,
        "thread_user_id": thread_user_id,
        "created_at": message.created_at.isoformat() if message.created_at else None,
    }


def _message_target_groups(message):
    if message.scope == ChatMessage.Scope.BROADCAST:
        return {CHAT_GLOBAL_GROUP}
    if message.scope == ChatMessage.Scope.TO_ADMIN:
        return {CHAT_ADMINS_GROUP, user_chat_group_name(message.sender_id)}
    return {CHAT_ADMINS_GROUP, user_chat_group_name(message.recipient_user_id)}


def _emit_groups(message_type, payload, groups):
    if not getattr(settings, "WEBSOCKETS_ENABLED", False):
        return

    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if not channel_layer:
        return

    for group in groups:
        try:
            async_to_sync(channel_layer.group_send)(
                group,
                {
                    "type": "chat.event",
                    "message_type": message_type,
                    "payload": payload,
                },
            )
        except Exception as exc:
            logger.warning("Chat realtime signal yuborilmadi: %s", exc, extra={"group": group, "message_type": message_type})


def emit_chat_message_events(message):
    groups = _message_target_groups(message)
    _emit_groups("chat_message", serialize_chat_message(message), groups)
    _emit_groups("chat_notification", serialize_chat_notification(message), groups)


def create_chat_message(*, sender, body, recipient_user=None, is_broadcast=False):
    text = str(body or "").strip()
    if not text:
        raise ValueError("Xabar matni bo'sh bo'lmasligi kerak.")

    if sender.role == "admin":
        if is_broadcast:
            if recipient_user is not None:
                raise ValueError("Broadcast xabar uchun recipient_user yuborilmaydi.")
            scope = ChatMessage.Scope.BROADCAST
        else:
            if recipient_user is None:
                raise ValueError("Admin direct xabar uchun recipient_user kerak.")
            if recipient_user.role == "admin":
                raise ValueError("Admin faqat oddiy userlarga yoki hammaga xabar yubora oladi.")
            scope = ChatMessage.Scope.TO_USER
    else:
        if is_broadcast or recipient_user is not None:
            raise ValueError("User faqat adminga xabar yubora oladi.")
        scope = ChatMessage.Scope.TO_ADMIN

    message = ChatMessage.objects.create(
        sender=sender,
        recipient_user=recipient_user,
        scope=scope,
        body=text,
        seen_by_admin=(scope != ChatMessage.Scope.TO_ADMIN),
        seen_by_user=(scope == ChatMessage.Scope.TO_ADMIN),
    )
    message = ChatMessage.objects.select_related("sender", "recipient_user").get(pk=message.pk)
    emit_chat_message_events(message)
    return message


def direct_thread_queryset_for_actor(actor, target_user=None):
    queryset = ChatMessage.objects.select_related("sender", "recipient_user")
    if actor.role == "admin":
        if target_user is None:
            return queryset.none()
        return queryset.filter(
            Q(scope=ChatMessage.Scope.TO_ADMIN, sender=target_user)
            | Q(scope=ChatMessage.Scope.TO_USER, recipient_user=target_user)
        )
    return queryset.filter(
        Q(scope=ChatMessage.Scope.TO_ADMIN, sender=actor)
        | Q(scope=ChatMessage.Scope.TO_USER, recipient_user=actor)
    )


def broadcast_messages_queryset():
    return ChatMessage.objects.select_related("sender", "recipient_user").filter(scope=ChatMessage.Scope.BROADCAST)


def mark_direct_thread_read(actor, target_user=None):
    now = timezone.now()
    if actor.role == "admin":
        if target_user is None:
            return 0
        return ChatMessage.objects.filter(
            scope=ChatMessage.Scope.TO_ADMIN,
            sender=target_user,
            seen_by_admin=False,
        ).update(seen_by_admin=True, updated_at=now)

    return ChatMessage.objects.filter(
        scope=ChatMessage.Scope.TO_USER,
        recipient_user=actor,
        seen_by_user=False,
    ).update(seen_by_user=True, updated_at=now)


def build_unread_summary(actor):
    if actor.role == "admin":
        unread_qs = ChatMessage.objects.filter(scope=ChatMessage.Scope.TO_ADMIN, seen_by_admin=False)
        user_ids = set(unread_qs.values_list("sender_id", flat=True))
        total_threads = len(
            set(ChatMessage.objects.filter(scope=ChatMessage.Scope.TO_ADMIN).values_list("sender_id", flat=True))
            | set(ChatMessage.objects.filter(scope=ChatMessage.Scope.TO_USER).values_list("recipient_user_id", flat=True))
        )
        return {
            "role": "admin",
            "unread_direct_count": unread_qs.count(),
            "unread_threads_count": len(user_ids),
            "total_threads": total_threads,
            "broadcast_messages_count": broadcast_messages_queryset().count(),
        }

    return {
        "role": actor.role,
        "unread_direct_count": ChatMessage.objects.filter(
            scope=ChatMessage.Scope.TO_USER,
            recipient_user=actor,
            seen_by_user=False,
        ).count(),
        "broadcast_messages_count": broadcast_messages_queryset().count(),
    }


def build_admin_thread_summaries():
    to_admin_user_ids = set(ChatMessage.objects.filter(scope=ChatMessage.Scope.TO_ADMIN).values_list("sender_id", flat=True))
    to_user_user_ids = set(
        ChatMessage.objects.filter(scope=ChatMessage.Scope.TO_USER, recipient_user__isnull=False).values_list(
            "recipient_user_id", flat=True
        )
    )
    user_ids = list(to_admin_user_ids | to_user_user_ids)
    users_map = Users.objects.in_bulk(user_ids)

    items = []
    for user_id in user_ids:
        target_user = users_map.get(user_id)
        if not target_user:
            continue

        thread_qs = direct_thread_queryset_for_actor(target_user, target_user=None)
        # target_user uchun emas, admin view uchun threadni qo'lda quramiz
        thread_qs = ChatMessage.objects.select_related("sender", "recipient_user").filter(
            Q(scope=ChatMessage.Scope.TO_ADMIN, sender_id=user_id)
            | Q(scope=ChatMessage.Scope.TO_USER, recipient_user_id=user_id)
        )
        last_message = thread_qs.order_by("-created_at", "-id").first()
        if not last_message:
            continue

        items.append(
            {
                "user": _user_payload(target_user),
                "messages_count": thread_qs.count(),
                "unread_count": thread_qs.filter(
                    scope=ChatMessage.Scope.TO_ADMIN,
                    sender_id=user_id,
                    seen_by_admin=False,
                ).count(),
                "last_message": serialize_chat_message(last_message),
                "updated_at": last_message.created_at.isoformat() if last_message.created_at else None,
            }
        )

    items.sort(key=lambda item: (item["updated_at"] or ""), reverse=True)
    return items
