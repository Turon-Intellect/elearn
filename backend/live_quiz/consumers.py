from asgiref.sync import sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from main_video.exam_face_access import assert_test_face_session

from .services.session_store import (
    LIVE_QUIZ_STATS_GROUP,
    active_sessions_count,
    build_session_payload,
    find_live_quiz_session,
    live_quiz_session_group_name,
)
from .services.stats import build_stats_snapshot


@sync_to_async
def _load_session_payload(code, user):
    session = find_live_quiz_session(code)
    is_teacher_view = user.role == "admin" or user.id == session["teacher_id"]
    if not is_teacher_view:
        assert_test_face_session(user, "live_quiz", session["quiz_id"], f"live:{session['code']}")
    return build_session_payload(session, viewer_id=user.id, is_teacher_view=is_teacher_view)


@sync_to_async
def _load_stats_payload():
    return build_stats_snapshot(active_sessions=active_sessions_count())


class LiveQuizSessionConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        code = self.scope.get("url_route", {}).get("kwargs", {}).get("code")
        if not code:
            await self.close(code=4404)
            return

        try:
            payload = await _load_session_payload(code, user)
        except Exception:
            await self.close(code=4404)
            return

        self.code = code
        self.group_name = live_quiz_session_group_name(code)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "payload": payload})

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def live_quiz_message(self, event):
        await self.send_json(
            {
                "type": event["message_type"],
                "payload": event["payload"],
            }
        )


class LiveQuizStatsConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add(LIVE_QUIZ_STATS_GROUP, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "payload": await _load_stats_payload()})

    async def disconnect(self, code):
        await self.channel_layer.group_discard(LIVE_QUIZ_STATS_GROUP, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def live_quiz_message(self, event):
        await self.send_json(
            {
                "type": event["message_type"],
                "payload": event["payload"],
            }
        )

