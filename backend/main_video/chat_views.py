from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .chat_serializers import ChatMessageSendSerializer
from .chat_services import (
    broadcast_messages_queryset,
    build_admin_thread_summaries,
    build_unread_summary,
    direct_thread_queryset_for_actor,
    mark_direct_thread_read,
    serialize_chat_message,
)
from .models import Users


class ChatViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _limit(self, default=100, max_value=300):
        raw_value = self.request.query_params.get("limit")
        if raw_value in (None, ""):
            return default
        try:
            value = int(raw_value)
        except (TypeError, ValueError) as exc:
            raise ValidationError({"limit": "limit butun son bo'lishi kerak."}) from exc
        return max(1, min(value, max_value))

    def _target_user_for_admin(self):
        raw_user_id = self.request.query_params.get("user_id") or self.request.data.get("user_id")
        if raw_user_id in (None, ""):
            raise ValidationError({"user_id": "Admin uchun user_id yuborilishi kerak."})
        try:
            user_id = int(raw_user_id)
        except (TypeError, ValueError) as exc:
            raise ValidationError({"user_id": "user_id noto'g'ri."}) from exc

        target_user = Users.objects.filter(id=user_id).first()
        if not target_user:
            raise ValidationError({"user_id": "User topilmadi."})
        if target_user.role == "admin":
            raise ValidationError({"user_id": "Admin thread uchun oddiy user tanlanadi."})
        return target_user

    @action(detail=False, methods=["get"], url_path="conversation")
    def conversation(self, request):
        actor = request.user
        target_user = self._target_user_for_admin() if actor.role == "admin" else None

        mark_direct_thread_read(actor, target_user=target_user)
        messages = list(
            direct_thread_queryset_for_actor(actor, target_user=target_user).order_by("-created_at", "-id")[: self._limit()]
        )
        messages.reverse()

        payload = {
            "conversation_type": "admin_user_direct" if actor.role == "admin" else "my_admin_chat",
            "messages": [serialize_chat_message(message) for message in messages],
            "notifications": build_unread_summary(actor),
        }
        if target_user is not None:
            payload["target_user"] = {
                "id": target_user.id,
                "hemis_id": target_user.hemis_id,
                "first_name": target_user.first_name,
                "last_name": target_user.last_name,
                "role": target_user.role,
                "image": target_user.image,
            }
        return Response(payload)

    @action(detail=False, methods=["get"], url_path="broadcasts")
    def broadcasts(self, request):
        messages = list(broadcast_messages_queryset().order_by("-created_at", "-id")[: self._limit()])
        messages.reverse()
        return Response(
            {
                "messages": [serialize_chat_message(message) for message in messages],
                "count": len(messages),
            }
        )

    @action(detail=False, methods=["get"], url_path="threads")
    def threads(self, request):
        if request.user.role != "admin":
            raise PermissionDenied("Faqat admin threadlar ro'yxatini ko'ra oladi.")
        items = build_admin_thread_summaries()
        return Response({"count": len(items), "results": items, "notifications": build_unread_summary(request.user)})

    @action(detail=False, methods=["get"], url_path="notifications")
    def notifications(self, request):
        return Response(build_unread_summary(request.user))

    @action(detail=False, methods=["post"], url_path="mark-read")
    def mark_read(self, request):
        actor = request.user
        target_user = self._target_user_for_admin() if actor.role == "admin" else None
        updated = mark_direct_thread_read(actor, target_user=target_user)
        return Response({"updated_count": updated, "notifications": build_unread_summary(actor)})

    @action(detail=False, methods=["post"], url_path="send")
    def send(self, request):
        serializer = ChatMessageSendSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        message = serializer.save()
        return Response(serialize_chat_message(message), status=status.HTTP_201_CREATED)
