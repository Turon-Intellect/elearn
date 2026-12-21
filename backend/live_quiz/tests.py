from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from main_video.models import Category, Users

from live_quiz.models import LiveQuiz, LiveQuizChoice, LiveQuizQuestion
from live_quiz.services.scoring import calculate_live_quiz_score
from live_quiz.services.stats import record_quiz_created


TEST_CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test-default-cache",
    },
    "live_quiz": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test-live-quiz-cache",
    },
}


@override_settings(CACHES=TEST_CACHES, FACE_ID_TESTS_ENABLED=False)
class LiveQuizFlowTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.teacher = Users.objects.create_user(
            username="live-teacher",
            hemis_id="LIVE-TEA-1",
            password="test-pass-123",
            role="teacher",
            first_name="Ali",
        )
        self.student = Users.objects.create_user(
            username="live-student",
            hemis_id="LIVE-STD-1",
            password="test-pass-123",
            role="student",
            first_name="Hasan",
        )
        self.category = Category.objects.create(title="Matematika")
        self.quiz = LiveQuiz.objects.create(
            title="Tezkor test",
            description="Realtime quiz",
            category=self.category,
            teacher=self.teacher,
            is_active=True,
        )
        record_quiz_created(self.quiz)
        self.question = LiveQuizQuestion.objects.create(
            live_quiz=self.quiz,
            text="2 + 2 nechchi?",
            order=1,
            time_limit_seconds=20,
        )
        self.choice_a = LiveQuizChoice.objects.create(question=self.question, text="3", order=1, is_correct=False)
        self.choice_b = LiveQuizChoice.objects.create(question=self.question, text="4", order=2, is_correct=True)
        LiveQuizChoice.objects.create(question=self.question, text="5", order=3, is_correct=False)
        LiveQuizChoice.objects.create(question=self.question, text="6", order=4, is_correct=False)

    def test_scoring_formula_rewards_speed(self):
        fast = calculate_live_quiz_score(total_time_seconds=20, remaining_time_seconds=20, is_correct=True)
        slow = calculate_live_quiz_score(total_time_seconds=20, remaining_time_seconds=1, is_correct=True)
        wrong = calculate_live_quiz_score(total_time_seconds=20, remaining_time_seconds=20, is_correct=False)

        self.assertEqual(fast, 1000)
        self.assertGreater(fast, slow)
        self.assertEqual(wrong, 0)

    def test_live_quiz_prepare_join_start_answer_and_finish(self):
        self.client.force_authenticate(self.teacher)
        prepare_response = self.client.post(f"/api/live-quiz/live-quizzes/{self.quiz.id}/prepare/")
        self.assertEqual(prepare_response.status_code, 200)
        code = prepare_response.json()["code"]

        self.client.force_authenticate(self.student)
        join_response = self.client.post(
            "/api/live-quiz/live-quizzes/join/",
            {"code": code, "display_name": "Talaba 1"},
            format="json",
        )
        self.assertEqual(join_response.status_code, 200)
        self.assertEqual(join_response.json()["joined_count"], 1)

        self.client.force_authenticate(self.teacher)
        start_response = self.client.post(
            f"/api/live-quiz/live-quizzes/{self.quiz.id}/start/",
            {"code": code},
            format="json",
        )
        self.assertEqual(start_response.status_code, 200)
        self.assertEqual(start_response.json()["status"], "question")

        self.client.force_authenticate(self.student)
        answer_response = self.client.post(
            "/api/live-quiz/live-quizzes/answer/",
            {"code": code, "choice_id": self.choice_b.id},
            format="json",
        )
        self.assertEqual(answer_response.status_code, 200)
        self.assertTrue(answer_response.json()["is_correct"])
        self.assertGreater(answer_response.json()["score"], 0)

        self.client.force_authenticate(self.teacher)
        leaderboard_response = self.client.post(
            f"/api/live-quiz/live-quizzes/{self.quiz.id}/advance/",
            {"code": code},
            format="json",
        )
        self.assertEqual(leaderboard_response.status_code, 200)
        self.assertEqual(leaderboard_response.json()["status"], "leaderboard")
        self.assertEqual(len(leaderboard_response.json()["leaderboard"]), 1)

        finish_response = self.client.post(
            f"/api/live-quiz/live-quizzes/{self.quiz.id}/advance/",
            {"code": code},
            format="json",
        )
        self.assertEqual(finish_response.status_code, 200)
        self.assertEqual(finish_response.json()["status"], "finished")

    def test_stats_endpoint_returns_aggregates(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.get("/api/live-quiz/live-quizzes/stats/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["teachers_created_count"], 1)
        self.assertEqual(data["total_quizzes_created"], 1)
        self.assertEqual(data["active_sessions"], 0)
        self.assertEqual(data["category_usage"][0]["subject_name"], "Matematika")


# Create your tests here.
