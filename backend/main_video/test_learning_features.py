import tempfile
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from core.private_storage import private_media_storage
from .models import ActivityEvent, Category, Course, FaceEnrollment, FaceVerificationLog, LessonResource, Section, Users, Video


def image_upload(name="face.png"):
    data = BytesIO()
    Image.new("RGB", (10, 10), "blue").save(data, "PNG")
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/png")

def pdf_upload():
    data = BytesIO()
    Image.new("RGB", (20, 20), "white").save(data, "PDF")
    return SimpleUploadedFile("slides.pdf", data.getvalue(), content_type="application/pdf")


class LearningFeatureTests(TestCase):
    def setUp(self):
        self.files = tempfile.TemporaryDirectory()
        self.addCleanup(self.files.cleanup)
        settings = override_settings(BASE_DIR=Path(self.files.name), MEDIA_ROOT=self.files.name, FACE_ID_LOGIN_ENABLED=True,
                                     FACE_VERIFICATION_RESOURCES={"login"}, DEMO_MODE=True)
        settings.enable()
        self.addCleanup(settings.disable)
        for model, name in ((LessonResource, "file"), (FaceEnrollment, "reference_image")):
            field = model._meta.get_field(name)
            original = field.storage
            field.storage = private_media_storage()
            self.addCleanup(setattr, field, "storage", original)
        self.teacher = Users.objects.create_user(username="teacher", hemis_id="teacher", password="Teacher123!", role="teacher")
        self.student = Users.objects.create_user(username="student", hemis_id="student", password="Student123!", role="student")
        category = Category.objects.create(title="Lessons")
        self.course = Course.objects.create(title="Course", category=category)
        self.course.teacher.add(self.teacher)
        from intellect.models import CourseAudience
        CourseAudience.objects.create(course=self.course).students.add(self.student)
        self.section = Section.objects.create(course=self.course, title="Section")
        self.video = Video.objects.create(section=self.section, title="Lesson", video_file="videos/local.mp4")
        self.client = APIClient()

    def create_material(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.post("/api/lesson-resources/", {
            "video": self.video.pk, "kind": "presentation", "title": "Slides",
            "file": pdf_upload(),
        }, format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        return LessonResource.objects.get(pk=response.data["id"])

    def test_material_upload_private_storage_and_authorized_download(self):
        resource = self.create_material()
        with resource.file.open("rb") as stored:
            expected = stored.read()
        self.assertTrue(Path(resource.file.path).is_relative_to(Path(self.files.name) / "storage" / "private_media"))
        self.client.force_authenticate(self.student)
        response = self.client.get(f"/api/lesson-resources/{resource.pk}/download/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b"".join(response.streaming_content), expected)
        self.assertIn("attachment", response["Content-Disposition"])
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f"/api/lesson-resources/{resource.pk}/download/").status_code, 401)
        self.assertEqual(self.client.get(resource.file.url).status_code, 302)

    def test_locked_lesson_materials_are_hidden_and_students_cannot_upload(self):
        resource = self.create_material()
        self.section.is_blocked = True
        self.section.save()
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f"/api/lesson-resources/{resource.pk}/download/").status_code, 403)
        self.assertEqual(self.client.get(f"/api/lesson-resources/?video={self.video.pk}").data, [])
        response = self.client.post("/api/lesson-resources/", {
            "video": self.video.pk, "kind": "lecture", "title": "Lecture", "lecture_text": "Text",
        })
        self.assertEqual(response.status_code, 403)

    def test_lecture_text_is_in_video_payload_and_foreign_teachers_cannot_edit(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.post("/api/lesson-resources/", {
            "video": self.video.pk, "kind": "lecture", "title": "Lecture", "lecture_text": "First paragraph\nSecond paragraph",
        })
        self.assertEqual(response.status_code, 201, response.data)
        sections = self.client.get(f"/api/section_one/?course={self.course.pk}")
        self.assertEqual(sections.status_code, 200)
        self.assertEqual(sections.data[0]["videos"][0]["resources"][0]["lecture_text"], "First paragraph\nSecond paragraph")
        other = Users.objects.create_user(username="other", hemis_id="other", password="Other123!", role="teacher")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.delete(f"/api/lesson-resources/{response.data['id']}/").status_code, 403)

    def test_material_delete_removes_owned_file(self):
        resource = self.create_material()
        path = Path(resource.file.path)
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(f"/api/lesson-resources/{resource.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(path.exists())

    def test_users_without_reference_photo_can_log_in_normally(self):
        response = self.client.post("/api/token/", {"hemis_id": "student", "password": "Student123!"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("access", response.data)

    @patch("main_video.face_id_views._extract_face_feature")
    def test_enrollment_requires_password_and_enables_face_login(self, feature):
        self.client.force_authenticate(self.student)
        failed = self.client.post("/api/face-id/enroll/", {"password": "wrong", "reference_image": image_upload()}, format="multipart")
        self.assertEqual(failed.status_code, 400)
        self.assertFalse(FaceEnrollment.objects.filter(user=self.student).exists())
        saved = self.client.post("/api/face-id/enroll/", {"password": "Student123!", "reference_image": image_upload()}, format="multipart")
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertTrue(FaceEnrollment.objects.get(user=self.student).enabled)

    def test_enrolled_user_cannot_get_tokens_without_face_check(self):
        FaceEnrollment.objects.create(user=self.student, reference_image=image_upload())
        before = OutstandingToken.objects.count()
        response = self.client.post("/api/token/", {"hemis_id": "student", "password": "Student123!"})
        self.assertEqual(response.status_code, 400)
        self.assertTrue(response.data["face_id_required"])
        self.assertNotIn("access", response.data)
        self.assertEqual(OutstandingToken.objects.count(), before)

    @patch("requests.sessions.Session.request", side_effect=AssertionError("External request attempted"))
    @patch("main_video.face_verification._compute_similarity_score", return_value=95)
    def test_matching_face_allows_login_and_logs_locally(self, comparison, network):
        FaceEnrollment.objects.create(user=self.student, reference_image=image_upload())
        response = self.client.post("/api/token/", {"hemis_id": "student", "password": "Student123!", "selfie": image_upload("selfie.png")}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["face_verification_required"])
        self.assertTrue(FaceVerificationLog.objects.get(user=self.student).is_match)
        comparison.assert_called_once()
        network.assert_not_called()

    @patch("main_video.face_verification._compute_similarity_score", return_value=5)
    def test_nonmatching_face_is_denied_without_issuing_tokens(self, comparison):
        FaceEnrollment.objects.create(user=self.student, reference_image=image_upload())
        before = OutstandingToken.objects.count()
        response = self.client.post("/api/token/", {"hemis_id": "student", "password": "Student123!", "selfie": image_upload("selfie.png")}, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertNotIn("access", response.data)
        self.assertEqual(OutstandingToken.objects.count(), before)
        self.assertFalse(FaceVerificationLog.objects.get(user=self.student).is_match)

    @override_settings(FACE_VERIFICATION_COSINE_THRESHOLD=None, FACE_VERIFICATION_MATCH_THRESHOLD=70)
    @patch("main_video.face_verification._compute_similarity_score")
    def test_face_login_enforces_seventy_percent_and_reports_actual_score(self, comparison):
        FaceEnrollment.objects.create(user=self.student, reference_image=image_upload())
        for score, accepted in ((21.48, False), (69.99, False), (70, True), (70.01, True)):
            with self.subTest(score=score):
                comparison.return_value = score
                tokens_before = OutstandingToken.objects.count()
                response = self.client.post("/api/token/", {
                    "hemis_id": "student", "password": "Student123!",
                    "selfie": image_upload("selfie.png"),
                }, format="multipart", REMOTE_ADDR="192.0.2.70")
                self.assertEqual(response.status_code, 200 if accepted else 400, response.data)
                self.assertEqual("access" in response.data, accepted)
                if accepted:
                    self.assertEqual(response.data["similarity_percent"], score)
                    self.assertEqual(response.data["required_similarity_percent"], 70)
                else:
                    self.assertEqual(OutstandingToken.objects.count(), tokens_before)
                    self.assertIn(f"O'xshashlik: {score:.2f}%", response.data["detail"])
                    self.assertIn("Kerakli minimum: 70.00%", response.data["detail"])
                latest = FaceVerificationLog.objects.filter(user=self.student).latest("id")
                self.assertEqual(latest.is_match, accepted)
                self.assertEqual(latest.similarity_score, score)
                self.assertEqual(latest.threshold, 70)

    def test_security_events_are_recorded_for_the_authenticated_user(self):
        self.client.force_authenticate(self.student)
        response = self.client.post("/api/monitoring/event/", {
            "event_type": "test_security", "status": "warning", "page": "/test",
            "metadata": {"reason": "window_blur", "resource": {"type": "section_quiz", "id": 1}},
        }, format="json")
        self.assertIn(response.status_code, (200, 201), response.data)
        event = ActivityEvent.objects.get(user=self.student, event_type="test_security")
        self.assertEqual(event.metadata["reason"], "window_blur")

    @patch("requests.sessions.Session.request", side_effect=AssertionError("External request attempted"))
    def test_real_local_face_engine_performs_login_and_rejects_blank_selfie(self, network):
        fixture = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "opencv-face-sample.jpg"
        if not fixture.exists():
            self.skipTest("Face portrait fixtures are excluded from the reviewer distribution.")
        portrait = fixture.read_bytes()
        FaceEnrollment.objects.create(user=self.student, reference_image=SimpleUploadedFile("reference.jpg", portrait, content_type="image/jpeg"))
        response = self.client.post("/api/token/", {
            "hemis_id": "student", "password": "Student123!",
            "selfie": SimpleUploadedFile("camera.jpg", portrait, content_type="image/jpeg"),
        }, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertGreaterEqual(response.data["similarity_score"], 90)
        rejected = self.client.post("/api/token/", {
            "hemis_id": "student", "password": "Student123!", "selfie": image_upload("no-face.png"),
        }, format="multipart")
        self.assertEqual(rejected.status_code, 400)
        self.assertNotIn("access", rejected.data)
        network.assert_not_called()
