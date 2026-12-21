from io import BytesIO, StringIO
from pathlib import Path
import struct
import tempfile
import zipfile
from unittest.mock import patch
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework_simplejwt.tokens import AccessToken
from main_video.models import Users, Category, Course, Section, Video, LessonResource
from main_video.lesson_resources import LessonResourceSerializer
from intellect.models import CourseAudience

def executable(name="postgresql-19-windows-x64.exe"):
    # Inert PE-header fixture for content validation. It is never executed.
    content = bytearray(512)
    content[:2] = b"MZ"
    struct.pack_into("<I", content, 0x3C, 128)
    content[128:132] = b"PE\x00\x00"
    return SimpleUploadedFile(name, bytes(content), content_type="application/octet-stream")

def package(name="tools.zip", entry="installer/setup.exe"):
    data = BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        archive.writestr(entry, b"local program package")
    return SimpleUploadedFile(name, data.getvalue(), content_type="application/zip")

class SoftwareMaterialTests(TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        override = override_settings(BASE_DIR=Path(self.folder.name), ANTIVIRUS_EXECUTABLE="")
        override.enable()
        self.addCleanup(override.disable)
        from core.private_storage import private_media_storage
        field = LessonResource._meta.get_field("file")
        previous = field.storage
        field.storage = private_media_storage()
        self.addCleanup(setattr, field, "storage", previous)
        self.teacher = Users.objects.create_user(username="author", hemis_id="author", role="teacher")
        self.student = Users.objects.create_user(username="reader", hemis_id="reader", role="student")
        self.foreign = Users.objects.create_user(username="foreign", hemis_id="foreign", role="student")
        category = Category.objects.create(title="Programs")
        self.course = Course.objects.create(title="Database", category=category)
        self.course.teacher.add(self.teacher)
        CourseAudience.objects.create(course=self.course).students.add(self.student)
        section = Section.objects.create(course=self.course, title="Installation")
        self.video = Video.objects.create(section=section, title="Installation lesson", video_file="videos/example.mp4")
        self.client = APIClient()
        self.client.force_authenticate(self.teacher)
    def upload(self, file=None, **extra):
        data = {"video": self.video.pk, "title": "PostgreSQL installer", "kind": "software", "status": "published", **extra}
        if file:
            data["file"] = file
        return self.client.post("/api/intellect/materials/", data, format="multipart")
    def test_program_upload_preserves_filename_and_uses_private_storage(self):
        response = self.upload(executable())
        self.assertEqual(response.status_code, 201, response.data)
        obj = LessonResource.objects.get(pk=response.data["id"])
        self.assertEqual(response.data["file_name"], "postgresql-19-windows-x64.exe")
        self.assertEqual(response.data["file_size"], 512)
        self.assertNotEqual(Path(obj.file.name).name, response.data["file_name"])
        self.assertTrue(Path(obj.file.path).is_relative_to(Path(self.folder.name) / "storage" / "private_media"))
    def test_installer_over_100_mb_is_allowed_but_over_2_gb_is_rejected(self):
        request = APIRequestFactory().post("/")
        request.user = self.teacher
        upload = executable()
        upload.size = 110 * 1024 * 1024  # Validate upload metadata without allocating 110 MB.
        form = LessonResourceSerializer(data={"video": self.video.pk, "title": "Large installer", "kind": "software", "file": upload}, context={"request": request})
        self.assertTrue(form.is_valid(), form.errors)
        too_big = executable()
        too_big.size = 2 * 1024 ** 3 + 1
        form = LessonResourceSerializer(data={"video": self.video.pk, "title": "Too large", "kind": "software", "file": too_big}, context={"request": request})
        self.assertFalse(form.is_valid())
        self.assertIn("file", form.errors)
    def test_upload_policy_reports_separate_document_and_software_limits(self):
        response = self.client.get("/api/intellect/materials/upload-policy/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["software"]["max_bytes"], 2 * 1024 ** 3)
        self.assertEqual(response.data["literature"]["max_bytes"], 100 * 1024 ** 2)
        self.assertIn(".exe", response.data["software"]["extensions"])

    def test_large_document_cannot_use_the_installer_limit(self):
        request = APIRequestFactory().post("/")
        request.user = self.teacher
        upload = SimpleUploadedFile("notes.pdf", b"%PDF-1.4\n%%EOF", content_type="application/pdf")
        upload.size = 110 * 1024 ** 2
        form = LessonResourceSerializer(data={"video": self.video.pk, "title": "Oversized notes", "kind": "literature", "file": upload}, context={"request": request})
        self.assertFalse(form.is_valid())
        self.assertIn("100 MB", str(form.errors))

    @override_settings(MIGRATION_MODULES={})
    def test_production_migration_graph_contains_the_material_extension(self):
        from django.db.migrations.loader import MigrationLoader
        state = MigrationLoader(None).project_state()
        resource = state.models[("main_video", "lessonresource")]
        self.assertIn("external_url", resource.fields)
        self.assertIn("original_filename", resource.fields)
        self.assertIn(("software", "Dasturlar"), resource.fields["kind"].choices)
    def test_content_mismatch_and_path_traversal_archive_are_rejected(self):
        self.assertEqual(self.upload(SimpleUploadedFile("fake.exe", b"<html>not an installer</html>")).status_code, 400)
        self.assertEqual(self.upload(package(entry="../escape.exe")).status_code, 400)
        self.assertEqual(self.upload(package()).status_code, 201)
    @patch("requests.sessions.Session.request", side_effect=AssertionError("Links must never be fetched by the server"))
    def test_link_only_and_file_plus_link_materials(self, network):
        for kind in ("software", "literature", "presentation", "lecture"):
            response = self.upload(kind=kind, external_url="https://www.postgresql.org/download/windows/")
            self.assertEqual(response.status_code, 201, response.data)
            self.assertIsNone(response.data["download_url"])
            self.assertEqual(response.data["external_url"], "https://www.postgresql.org/download/windows/")
        response = self.upload(executable(), external_url="https://www.postgresql.org/")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data["download_url"])
        network.assert_not_called()
    def test_empty_material_and_unsafe_link_schemes_are_rejected(self):
        self.assertEqual(self.upload().status_code, 400)
        for url in ("javascript:alert(1)", "file:///C:/Windows/test.exe", "data:text/html,test", "ftp://example.org/file", "https://user:password@example.org/setup"):
            with self.subTest(url=url):
                self.assertEqual(self.upload(external_url=url).status_code, 400)
    def test_student_cannot_upload_and_unassigned_user_cannot_download(self):
        response = self.upload(executable())
        download = response.data["download_url"]
        self.client.force_authenticate(self.student)
        self.assertEqual(self.upload(executable()).status_code, 403)
        self.client.force_authenticate(self.foreign)
        self.assertEqual(self.client.get(download).status_code, 404)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(download).status_code, 401)
    def test_large_file_download_uses_head_cookie_and_supports_ranges(self):
        created = self.upload(executable())
        url = created.data["download_url"]
        self.client.force_authenticate(None)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + str(AccessToken.for_user(self.student)))
        head = self.client.head(url)
        try:
            self.assertEqual(head.status_code, 200)
            self.assertEqual(head["Content-Length"], "512")
            self.assertIn("postgresql-19-windows-x64.exe", head["Content-Disposition"])
            self.assertIn("attachment", head["Content-Disposition"])
            self.assertIn("elearn_media", head.cookies)
        finally:
            head.close()
        self.client.credentials()
        body = self.client.get(url, HTTP_RANGE="bytes=0-1")
        try:
            self.assertEqual(body.status_code, 206)
            self.assertEqual(b"".join(body.streaming_content), b"MZ")
            self.assertEqual(body["X-Content-Type-Options"], "nosniff")
        finally:
            body.close()
        # The download cookie cannot create or modify API objects.
        self.assertEqual(self.upload(external_url="https://example.org/").status_code, 401)
    def test_edit_adds_and_clears_optional_url_without_losing_the_file(self):
        created = self.upload(executable())
        url = f"/api/intellect/materials/{created.data['id']}/"
        response = self.client.patch(url, {"external_url": "https://www.postgresql.org/"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        response = self.client.patch(url, {"external_url": ""}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["external_url"], "")
        self.assertEqual(response.data["file_name"], created.data["file_name"])
    def test_demo_schema_upgrade_is_idempotent_and_keeps_materials(self):
        created = self.upload(executable())
        for _ in range(2):
            call_command("upgrade_demo_schema", stdout=StringIO())
        self.assertTrue(LessonResource.objects.filter(pk=created.data["id"]).exists())
