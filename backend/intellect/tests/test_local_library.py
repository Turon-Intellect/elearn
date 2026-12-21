import tempfile
from datetime import timedelta
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken
from main_video.models import Category, Course, Section, Video, Users, Quiz, Question, QuizSession, VideoProgress
from intellect.models import CourseAudience, ExamSession


class LocalLibraryTests(TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        override = override_settings(MEDIA_ROOT=self.tmp.name)
        override.enable()
        self.addCleanup(override.disable)
        self.student = Users.objects.create_user(username="viewer", hemis_id="viewer")
        self.admin = Users.objects.create_user(username="manager", hemis_id="manager", role="admin")
        category = Category.objects.create(title="Local lessons")
        self.course = Course.objects.create(title="Assigned course", category=category)
        self.foreign = Course.objects.create(title="Foreign course", category=category)
        CourseAudience.objects.create(course=self.course).students.add(self.student)
        self.section = Section.objects.create(title="Local topic", course=self.course)
        other = Section.objects.create(title="Foreign topic", course=self.foreign)
        self.content = b"\x00\x00\x00\x18ftypmp42" + bytes(range(128))
        self.available = Video.objects.create(section=self.section, title="Uploaded video",
            video_file=SimpleUploadedFile("uploaded.mp4", self.content, content_type="video/mp4"))
        self.missing = Video.objects.create(section=self.section, title="Unrestored legacy lesson", video_file="videos/missing.mp4")
        self.foreign_video = Video.objects.create(section=other, title="Foreign video",
            video_file=SimpleUploadedFile("other.mp4", self.content, content_type="video/mp4"))
        self.quiz = Quiz.objects.create(section=self.section, is_blocked=False, questions_count=1, time_limit=10)
        self.foreign_quiz = Quiz.objects.create(section=other, is_blocked=False, questions_count=1)
        for quiz in (self.quiz, self.foreign_quiz):
            Question.objects.create(quiz=quiz, question="Existing local question", option1="A", option2="B", option3="C", option4="D", correct_answer="1")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_library_excludes_missing_files_and_preserves_existing_records(self):
        response = self.client.get("/api/intellect/local-library/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual({row["id"] for row in response.data["videos"]}, {self.available.pk, self.foreign_video.pk})
        self.assertEqual(response.data["summary"]["missing_video_files"], 1)
        self.assertEqual(response.data["summary"]["tests"], 2)
        self.assertEqual(response.data["summary"]["questions"], 2)
        self.assertTrue(Video.objects.filter(pk=self.missing.pk).exists())
        self.assertEqual(QuizSession.objects.count(), 0)

    def test_student_only_sees_assigned_courses_and_no_answer_keys(self):
        self.client.force_authenticate(self.student)
        response = self.client.get("/api/intellect/local-library/")
        self.assertEqual([row["id"] for row in response.data["videos"]], [self.available.pk])
        self.assertEqual([row["id"] for row in response.data["tests"]], [self.quiz.pk])
        self.assertNotIn("correct_answer", str(response.data))
        self.assertFalse(response.data["tests"][0]["is_accessible"])

    def test_library_video_link_selects_the_uploaded_lesson(self):
        response = self.client.get("/api/intellect/local-library/")
        video = next(row for row in response.data["videos"] if row["id"] == self.available.pk)
        self.assertEqual(video["url"], f"/categories/courses/{self.course.category_id}/videos/{self.course.pk}?video={self.available.pk}")

    def test_filters_and_anonymous_access(self):
        response = self.client.get(f"/api/intellect/local-library/?course={self.course.pk}")
        self.assertEqual(len(response.data["videos"]), 1)
        self.assertEqual(len(response.data["tests"]), 1)
        self.assertEqual(self.client.get("/api/intellect/local-library/?course=wrong").status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/intellect/local-library/").status_code, 401)

    def test_native_video_ranges_work_after_cookie_bootstrap(self):
        self.client.force_authenticate(None)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + str(AccessToken.for_user(self.student)))
        bootstrap = self.client.get(f"/api/videos/{self.available.pk}/stream/", HTTP_RANGE="bytes=0-0")
        self.assertEqual(bootstrap.status_code, 206)
        self.assertIn("elearn_media", bootstrap.cookies)
        self.assertEqual(b"".join(bootstrap.streaming_content), self.content[:1])
        bootstrap.close()
        self.client.credentials()
        for header, expected in (("bytes=0-11", self.content[:12]), ("bytes=-16", self.content[-16:])):
            response = self.client.get(self.available.video_file.url, HTTP_RANGE=header)
            try:
                self.assertEqual(response.status_code, 206)
                self.assertEqual(b"".join(response.streaming_content), expected)
                self.assertEqual(response["Content-Type"], "video/mp4")
            finally:
                response.close()
        self.assertEqual(self.client.get(self.foreign_video.video_file.url).status_code, 403)

    def test_old_question_selection_does_not_expire_a_new_exam(self):
        legacy = QuizSession.objects.create(user=self.admin, quiz=self.quiz, question_ids=[self.quiz.questions.first().pk])
        QuizSession.objects.filter(pk=legacy.pk).update(created_at=timezone.now() - timedelta(days=30))
        result = self.client.post("/api/intellect/exams/", {"source": "section", "source_id": self.quiz.pk, "consent": True}, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(result.data["status"], "active")
        exam = ExamSession.objects.get(pk=result.data["id"])
        self.assertGreater(exam.deadline, timezone.now())
        resumed = self.client.post("/api/intellect/exams/", {"source": "section", "source_id": self.quiz.pk, "consent": True}, format="json")
        self.assertEqual(resumed.data["id"], result.data["id"])
        self.assertEqual(resumed.data["deadline"], result.data["deadline"])
