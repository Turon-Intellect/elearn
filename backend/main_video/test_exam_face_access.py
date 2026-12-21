import tempfile
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.private_storage import private_media_storage
from intellect.models import CourseAudience, ExamSession
from live_quiz.models import LiveQuiz, LiveQuizChoice, LiveQuizQuestion
from live_quiz.services.session_store import prepare_live_quiz_session, start_live_quiz_session
from .face_verification import build_face_verification_status
from .models import (Category, CategoryQuiz, CategoryQuizQuestion, CategoryQuizSession, Course,
                     FaceEnrollment, FaceVerificationLog, Question, Quiz, QuizResult, QuizSession,
                     Section, Users)
from .test_learning_features import image_upload


@override_settings(FACE_ID_TESTS_ENABLED=True, FACE_VERIFICATION_MATCH_THRESHOLD=70,
                   FACE_VERIFICATION_COSINE_THRESHOLD=None, FACE_VERIFICATION_BLOCK_ON_FAILURES=False)
class TestEntryFaceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.student = Users.objects.create_user(username="exam-face", hemis_id="exam-face", role="student")
        cls.other = Users.objects.create_user(username="other-face", hemis_id="other-face", role="student")
        cls.teacher = Users.objects.create_user(username="face-teacher", hemis_id="face-teacher", role="teacher")
        category = Category.objects.create(title="Face test subject")
        cls.course = Course.objects.create(title="Face test course", category=category)
        cls.course.teacher.add(cls.teacher)
        audience = CourseAudience.objects.create(course=cls.course)
        audience.students.add(cls.student, cls.other)
        section = Section.objects.create(course=cls.course, title="Face test topic")
        cls.quiz = Quiz.objects.create(section=section, is_blocked=False, questions_count=1)
        cls.question = Question.objects.create(quiz=cls.quiz, question="Section question", option1="A",
                                              option2="B", option3="C", option4="D", correct_answer="1")
        cls.category_quiz = CategoryQuiz.objects.create(title="General test", category=category,
                                                       teacher=cls.teacher, questions_count=1, max_attempts_per_user=5)
        cls.category_question = CategoryQuizQuestion.objects.create(quiz=cls.category_quiz, question="General question",
            option1="A", option2="B", option3="C", option4="D", correct_answer="1")
        cls.live = LiveQuiz.objects.create(title="Live face test", category=category, teacher=cls.teacher)
        live_question = LiveQuizQuestion.objects.create(live_quiz=cls.live, text="Live question")
        for index in range(1, 5):
            LiveQuizChoice.objects.create(question=live_question, text=str(index), order=index, is_correct=index == 1)

    def setUp(self):
        cache.clear()
        self.files = tempfile.TemporaryDirectory()
        self.addCleanup(self.files.cleanup)
        config = override_settings(BASE_DIR=Path(self.files.name), MEDIA_ROOT=self.files.name)
        config.enable()
        self.addCleanup(config.disable)
        field = FaceEnrollment._meta.get_field("reference_image")
        previous = field.storage
        field.storage = private_media_storage()
        self.addCleanup(setattr, field, "storage", previous)
        FaceEnrollment.objects.create(user=self.student, reference_image=image_upload())
        self.api = APIClient()
        self.api.force_authenticate(self.student)

    def verify(self, resource_type="section_quiz", resource_id=None, score=90):
        resource_id = self.quiz.pk if resource_id is None else resource_id
        with patch("main_video.face_verification._compute_similarity_score", return_value=score):
            return self.api.post("/api/face-verification/verify/", {
                "resource_type": resource_type, "resource_id": resource_id, "selfie": image_upload("selfie.png"),
            }, format="multipart")

    def start_exam(self, source="section", source_id=None):
        return self.api.post("/api/intellect/exams/", {
            "source": source, "source_id": self.quiz.pk if source_id is None else source_id, "consent": True,
        }, format="json")

    def test_no_reference_photo_does_not_exempt_student_from_test_face_check(self):
        FaceEnrollment.objects.filter(user=self.student).delete()
        response = self.start_exam()
        self.assertEqual(response.status_code, 403, response.data)
        self.assertTrue(response.data["face_enrollment_required"])
        self.assertFalse(ExamSession.objects.exists())
        self.assertFalse(QuizSession.objects.exists())
        self.assertEqual(self.verify().status_code, 400)

    def test_questions_and_timed_sessions_are_not_exposed_before_face_check(self):
        response = self.api.get("/api/quiz/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data[0]["questions"], [])
        self.assertFalse(QuizSession.objects.exists())
        response = self.start_exam()
        self.assertEqual(response.status_code, 403, response.data)
        self.assertNotIn("questions", response.data)
        self.assertFalse(QuizSession.objects.exists())
        self.assertFalse(ExamSession.objects.exists())

    def test_low_similarity_is_denied_and_does_not_authorize_test_entry(self):
        response = self.verify(score=69.99)
        self.assertEqual(response.status_code, 403, response.data)
        self.assertEqual(self.start_exam().status_code, 403)
        self.assertFalse(ExamSession.objects.exists())

    def test_removing_reference_photo_invalidates_an_unused_face_check(self):
        self.assertEqual(self.verify().status_code, 200)
        FaceEnrollment.objects.filter(user=self.student).delete()
        self.assertEqual(self.start_exam().status_code, 403)
        self.assertFalse(ExamSession.objects.exists())

    def test_matching_face_starts_exam_and_is_consumed_only_once(self):
        self.assertEqual(self.verify(score=70).status_code, 200)
        response = self.start_exam()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(len(response.data["questions"]), 1)
        exam_id = response.data["id"]
        self.assertEqual(self.start_exam().status_code, 403)
        self.assertEqual(self.api.post(f"/api/intellect/exams/{exam_id}/resume/", {}, format="json").status_code, 403)
        self.assertEqual(self.api.get(f"/api/intellect/exams/{exam_id}/").status_code, 200)
        self.assertEqual(ExamSession.objects.count(), 1)

    def test_active_exam_list_only_contains_metadata(self):
        self.verify()
        self.assertEqual(self.start_exam().status_code, 201)
        response = self.api.get("/api/intellect/exams/?active=1")
        self.assertEqual(response.data["results"][0]["questions"], [])

    def test_resume_requires_fresh_face_and_preserves_answers_and_deadline(self):
        self.verify()
        response = self.start_exam()
        self.assertEqual(response.status_code, 201, response.data)
        exam = ExamSession.objects.get(pk=response.data["id"])
        deadline = exam.deadline
        answer = {str(self.question.pk): "1"}
        self.assertEqual(self.api.patch(f"/api/intellect/exams/{exam.pk}/answers/", {"answers": answer}, format="json").status_code, 200)
        self.assertEqual(self.verify().status_code, 200)
        resumed = self.api.post(f"/api/intellect/exams/{exam.pk}/resume/", {}, format="json")
        self.assertEqual(resumed.status_code, 200, resumed.data)
        self.assertEqual(resumed.data["answers"], answer)
        exam.refresh_from_db()
        self.assertEqual(exam.deadline, deadline)

    def test_old_photo_check_and_login_check_cannot_authorize_a_new_test(self):
        self.verify()
        FaceVerificationLog.objects.filter(user=self.student).update(created_at=timezone.now() - timedelta(minutes=6))
        self.assertEqual(self.start_exam().status_code, 403)
        FaceVerificationLog.objects.create(user=self.student, resource_type="login", resource_id=self.student.pk,
            is_match=True, similarity_score=99, threshold=70, expires_at=timezone.now() + timedelta(hours=1))
        self.assertEqual(self.start_exam().status_code, 403)

    def test_face_check_is_bound_to_account_and_test_type(self):
        self.verify()
        self.assertEqual(self.start_exam("category", self.category_quiz.pk).status_code, 403)
        self.api.force_authenticate(self.other)
        self.assertEqual(self.start_exam().status_code, 403)

    def test_category_protected_exam_requires_its_own_face_check(self):
        self.assertEqual(self.verify("category_quiz", self.category_quiz.pk).status_code, 200)
        response = self.start_exam("category", self.category_quiz.pk)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["source"], "category")
        self.assertEqual(len(response.data["questions"]), 1)

    def test_preexisting_exam_cannot_be_read_or_answered_without_face(self):
        # Simulate an active session created before mandatory FaceID was enabled.
        with override_settings(FACE_ID_TESTS_ENABLED=False):
            response = self.start_exam()
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/api/intellect/exams/{response.data['id']}/"
        self.assertEqual(self.api.get(url).status_code, 403)
        self.assertEqual(self.api.patch(url + "answers/", {
            "answers": {str(self.question.pk): "1"},
        }, format="json").status_code, 403)
        self.assertEqual(self.verify().status_code, 200)
        self.assertEqual(self.api.post(url + "resume/", {}, format="json").status_code, 200)

    def test_section_legacy_entry_and_submission_require_face(self):
        url = f"/api/section_one/{self.quiz.section_id}/quiz/"
        self.assertEqual(self.api.get(url).status_code, 403)
        self.assertEqual(self.verify().status_code, 200)
        response = self.api.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data["questions"]), 1)
        self.assertEqual(self.api.get(f"/api/quiz/{self.quiz.pk}/").status_code, 403)
        result = self.api.post(f"/api/section_one/{self.quiz.section_id}/submit_quiz/", {
            "answers": [{"question_id": self.question.pk, "answer": "1"}],
        }, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(self.api.get(url).status_code, 403)
        self.assertTrue(build_face_verification_status(self.student, "section_quiz", self.quiz.pk)["requires_face_verification"])

    def test_manually_created_legacy_session_cannot_submit_without_face(self):
        QuizSession.objects.get_or_create_active(self.student, self.quiz)
        response = self.api.post(f"/api/section_one/{self.quiz.section_id}/submit_quiz/", {
            "answers": [{"question_id": self.question.pk, "answer": "1"}],
        }, format="json")
        self.assertEqual(response.status_code, 403, response.data)
        self.assertFalse(QuizResult.objects.exists())

    def test_category_entry_and_retake_require_separate_face_checks(self):
        url = f"/api/category-quizzes/{self.category_quiz.pk}/start/"
        self.assertEqual(self.api.get(url).status_code, 403)
        self.assertFalse(CategoryQuizSession.objects.exists())
        self.assertEqual(self.verify("category_quiz", self.category_quiz.pk).status_code, 200)
        self.assertEqual(self.api.get(url).status_code, 200)
        response = self.api.post(f"/api/category-quizzes/{self.category_quiz.pk}/submit/", {
            "answers": [{"question_id": self.category_question.pk, "answer": "1"}],
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.api.get(url).status_code, 403)
        self.assertEqual(self.verify("category_quiz", self.category_quiz.pk).status_code, 200)
        self.assertEqual(self.api.get(url).status_code, 200)

    def test_live_join_polling_and_new_game_require_matching_face(self):
        game = prepare_live_quiz_session(self.live, self.teacher)
        code = game["code"]
        join = lambda: self.api.post("/api/live-quiz/live-quizzes/join/", {"code": code}, format="json")
        self.assertEqual(join().status_code, 403)
        self.assertEqual(self.api.get("/api/live-quiz/live-quizzes/session-state/", {"code": code}).status_code, 403)
        self.assertEqual(self.verify("live_quiz", self.live.pk).status_code, 200)
        self.assertEqual(join().status_code, 200)
        self.assertEqual(join().status_code, 403)
        start_live_quiz_session(quiz=self.live, actor=self.teacher, code=code)
        preview = self.api.get("/api/live-quiz/live-quizzes/find-game/", {"code": code})
        self.assertIsNone(preview.data["current_question"])
        self.assertEqual(self.api.get("/api/live-quiz/live-quizzes/session-state/", {"code": code}).status_code, 200)
        second = prepare_live_quiz_session(self.live, self.teacher)
        self.assertEqual(self.api.post("/api/live-quiz/live-quizzes/join/", {"code": second["code"]}, format="json").status_code, 403)
