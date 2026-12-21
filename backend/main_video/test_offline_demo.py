import tempfile
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import connection
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Category, Course, Section, Users, Video
from .smart_rating import send_video_upload_score
from .serializers import VideosSerializer


class OfflineDemoTests(TestCase):
    def setUp(self):
        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        override = override_settings(MEDIA_ROOT=self.media.name, DEMO_MODE=True)
        override.enable()
        self.addCleanup(override.disable)
        self.teacher = Users.objects.create_user(
            username="local-teacher", hemis_id="local-teacher", role="teacher",
            hemis_teacher_id=123456, password="LocalTest123!",
        )
        category = Category.objects.create(title="Local category")
        self.course = Course.objects.create(title="Local course", category=category)
        self.course.teacher.add(self.teacher)
        self.section = Section.objects.create(title="Local section", course=self.course)

    @patch("requests.sessions.Session.request", side_effect=AssertionError("External network used"))
    def test_login_upload_persist_and_seek_without_external_network(self, network):
        client = APIClient()
        login = client.post("/api/token/", {
            "hemis_id": "local-teacher", "password": "LocalTest123!",
        }, format="json")
        self.assertEqual(login.status_code, 200, login.data)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        content = b"\x00\x00\x00\x18ftypmp42" + bytes(range(128))
        response = client.post("/api/videos/", {
            "title": "Uploaded local lesson", "section": self.section.id,
            "small_description": "Kept in project files",
            "video_file": SimpleUploadedFile("local-demo.mp4", content, content_type="video/mp4"),
        }, format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        video = Video.objects.get(id=response.data["id"])
        self.assertTrue(Path(video.video_file.path).is_relative_to(Path(self.media.name)))
        self.assertEqual(Path(video.video_file.path).read_bytes(), content)
        self.assertTrue(send_video_upload_score(video, actor=self.teacher)["skipped"])
        fresh_client = APIClient()
        fresh_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        bootstrap = fresh_client.get("/api/user_one/me/")
        self.assertEqual(bootstrap.status_code, 200)
        self.assertIn("elearn_media", bootstrap.cookies)
        fresh_client.credentials()
        playback = fresh_client.get(video.video_file.url, HTTP_RANGE="bytes=4-15")
        self.assertEqual(playback.status_code, 206)
        self.assertEqual(b"".join(playback.streaming_content), content[4:16])
        self.assertEqual(playback["Content-Range"], f"bytes 4-15/{len(content)}")
        playback.close()
        self.assertEqual(APIClient().get(video.video_file.url).status_code, 403)
        network.assert_not_called()

    def test_prepare_is_idempotent_and_keeps_existing_video(self):
        video = Video.objects.create(title="Existing lesson", section=self.section,
                                     video_file="videos/existing.mp4")
        for _ in range(2):
            call_command("prepare_offline_demo", stdout=StringIO())
        self.assertEqual(Users.objects.filter(hemis_id__startswith="demo-").count(), 3)
        self.assertEqual(Video.objects.get(pk=video.pk).video_file.name, "videos/existing.mp4")
        self.assertIsNone(VideosSerializer(video).data["video_file"])
        self.assertEqual(connection.vendor, "sqlite")
        for cache in settings.CACHES.values():
            self.assertNotIn("redis", cache["BACKEND"].lower())
