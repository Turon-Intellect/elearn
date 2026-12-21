from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.db import database_sync_to_async

from .comment_realtime import video_comment_group_name
from .models import Video
from .monitoring_services import ADMIN_MONITOR_GROUP


class AdminMonitoringConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated or getattr(user, "role", None) != "admin":
            await self.close(code=4403)
            return

        await self.channel_layer.group_add(ADMIN_MONITOR_GROUP, self.channel_name)
        await self.accept()
        await self.send_json(
            {
                "type": "connected",
                "message": "admin monitoring stream connected",
            }
        )

    async def disconnect(self, code):
        await self.channel_layer.group_discard(ADMIN_MONITOR_GROUP, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def monitor_message(self, event):
        await self.send_json(
            {
                "type": event["message_type"],
                "payload": event["payload"],
            }
        )


@database_sync_to_async
def _video_exists(video_id):
    return Video.objects.filter(id=video_id).exists()


class VideoCommentsConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        video_id = self.scope.get("url_route", {}).get("kwargs", {}).get("video_id")

        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        if not video_id or not await _video_exists(video_id):
            await self.close(code=4404)
            return

        self.video_id = video_id
        self.group_name = video_comment_group_name(video_id)

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json(
            {
                "type": "connected",
                "video": self.video_id,
            }
        )

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def comment_event(self, event):
        await self.send_json(
            {
                "type": event["event_type"],
                "comment": event["comment"],
            }
        )
