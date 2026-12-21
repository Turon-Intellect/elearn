from asgiref.sync import async_to_sync
from datetime import date, timedelta

from channels.testing import WebsocketCommunicator
from django.contrib.auth.models import AnonymousUser
from django.contrib.auth.hashers import check_password
from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory, APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from core.asgi import application
from main_video.models import (
    ActivityEvent,
    Category,
    CategoryQuiz,
    CategoryQuizAttempt,
    Comment,
    Course,
    CourseProgress,
    Group,
    LivePresence,
    Question,
    Quiz,
    QuizResult,
    Section,
    SectionProgress,
    Users,
    Video,
    VideoProgress,
    VideoRating,
)
from main_video.views import (
    CategoryQuizGrantViewSet,
    CategoryQuizQuestionViewSet,
    CategoryQuizViewSet,
    CertificateViewSet,
    can_start_vazifalar,
)


class SectionOneApiTests(APITestCase):
    def setUp(self):
        self.user = Users.objects.create_user(
            username="student01",
            hemis_id="H-0001",
            password="test-pass-123",
            role="student",
        )
        self.client.force_authenticate(self.user)

        self.category = Category.objects.create(title="Category 1")
        self.course = Course.objects.create(
            title="Course 1",
            category=self.category,
            author="Teacher",
            small_description="Course description",
            is_blocked=False,
        )
        self.section = Section.objects.create(
            title="Kirish",
            course=self.course,
            order=1,
            small_description="Section description",
            is_blocked=False,
        )

        self.video1 = Video.objects.create(
            title="Video 1",
            section=self.section,
            order=1,
            is_blocked=False,
            small_description="Video 1 desc",
            video_file=SimpleUploadedFile("video1.mp4", b"0123456789", content_type="video/mp4"),
        )
        self.video2 = Video.objects.create(
            title="Video 2",
            section=self.section,
            order=2,
            is_blocked=False,
            small_description="Video 2 desc",
            video_file=SimpleUploadedFile("video2.mp4", b"abcdefghij", content_type="video/mp4"),
        )

        now = timezone.now()
        VideoProgress.objects.create(
            user=self.user,
            video=self.video1,
            is_completed=True,
            completed_at=now,
        )
        VideoProgress.objects.create(
            user=self.user,
            video=self.video2,
            is_completed=True,
            completed_at=now,
        )

        self.quiz = Quiz.objects.create(
            section=self.section,
            is_blocked=False,
            time_limit=20,
            pass_percent=60,
            questions_count=2,
        )
        self.next_section = Section.objects.create(
            title="Davomi",
            course=self.course,
            order=2,
            small_description="Next section",
            is_blocked=True,
        )
        self.next_video = Video.objects.create(
            title="Next Video 1",
            section=self.next_section,
            order=1,
            is_blocked=True,
            small_description="Next video desc",
            video_file=SimpleUploadedFile("video3.mp4", b"klmnopqrst", content_type="video/mp4"),
        )
        self.question1 = Question.objects.create(
            quiz=self.quiz,
            question="Savol 1",
            option1="A",
            option2="B",
            option3="C",
            option4="D",
            correct_answer="1",
        )
        self.question2 = Question.objects.create(
            quiz=self.quiz,
            question="Savol 2",
            option1="A2",
            option2="B2",
            option3="C2",
            option4="D2",
            correct_answer="2",
        )

    def test_section_one_detail_returns_videos_and_quiz_with_user_result(self):
        QuizResult.objects.create(
            user=self.user,
            quiz=self.quiz,
            total_questions=2,
            correct_answers=2,
            percent=100,
            is_passed=True,
            started_at=timezone.now(),
            finished_at=timezone.now(),
        )

        response = self.client.get(f"/api/section_one/{self.section.id}/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["id"], self.section.id)
        self.assertEqual(len(data["videos"]), 2)
        self.assertEqual({v["id"] for v in data["videos"]}, {self.video1.id, self.video2.id})

        self.assertIsNotNone(data["quiz"])
        self.assertEqual(data["quiz"]["id"], self.quiz.id)
        self.assertEqual(data["quiz"]["section"], self.section.id)
        self.assertIsNotNone(data["quiz"]["user_result"])
        self.assertEqual(data["quiz"]["user_result"]["percent"], 100)

    def test_submit_quiz_and_check_status_returns_previous_result(self):
        section_response = self.client.get(f"/api/section_one/{self.section.id}/")
        self.assertEqual(section_response.status_code, 200)

        questions = section_response.json()["quiz"]["questions"]
        correct_map = {
            self.question1.id: self.question1.correct_answer,
            self.question2.id: self.question2.correct_answer,
        }
        answers = [{"question_id": q["id"], "answer": correct_map[q["id"]]} for q in questions]

        submit_response = self.client.post(
            f"/api/section_one/{self.section.id}/submit_quiz/",
            {"answers": answers},
            format="json",
        )
        self.assertEqual(submit_response.status_code, 200)
        submit_data = submit_response.json()
        self.assertTrue(submit_data["is_passed"])
        self.assertEqual(submit_data["percent"], 100)

        status_response = self.client.get(f"/api/section_one/{self.section.id}/check_quiz_status/")
        self.assertEqual(status_response.status_code, 200)
        status_data = status_response.json()
        self.assertTrue(status_data["quiz_exists"])
        self.assertTrue(status_data["has_previous_result"])
        self.assertEqual(status_data["previous_score"], 100)
        self.assertTrue(status_data["previous_passed"])

    def test_check_quiz_status_requires_all_section_videos(self):
        VideoProgress.objects.filter(user=self.user, video=self.video2).delete()

        response = self.client.get(f"/api/section_one/{self.section.id}/check_quiz_status/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertFalse(data["can_take_quiz"])
        self.assertFalse(data["all_videos_watched"])
        self.assertEqual(data["required_videos"][0]["id"], self.video2.id)

    def test_submit_quiz_is_forbidden_until_last_video_is_watched(self):
        VideoProgress.objects.filter(user=self.user, video=self.video2).delete()

        response = self.client.post(
            f"/api/section_one/{self.section.id}/submit_quiz/",
            {"answers": [{"question_id": self.question1.id, "answer": self.question1.correct_answer}]},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["required_video_id"], self.video2.id)

    def test_section_one_detail_does_not_expose_questions_until_quiz_is_accessible(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()
        self.quiz.is_blocked = True
        self.quiz.save(update_fields=["is_blocked"])

        response = self.client.get(f"/api/section_one/{self.section.id}/")
        self.assertEqual(response.status_code, 200)

        quiz_data = response.json()["quiz"]
        self.assertIsNotNone(quiz_data)
        self.assertFalse(quiz_data["is_accessible"])
        self.assertEqual(quiz_data["actual_questions_count"], 0)
        self.assertEqual(len(quiz_data["questions"]), 0)

    def test_section_one_detail_hides_locked_video_file_until_previous_video_is_completed(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()

        response = self.client.get(f"/api/section_one/{self.section.id}/")
        self.assertEqual(response.status_code, 200)

        videos = {video["id"]: video for video in response.json()["videos"]}
        self.assertTrue(videos[self.video1.id]["is_accessible"])
        self.assertIsNotNone(videos[self.video1.id]["video_file"])
        self.assertFalse(videos[self.video2.id]["is_accessible"])
        self.assertIsNone(videos[self.video2.id]["video_file"])

    def test_section_one_detail_auto_unlocks_quiz_after_all_videos_completed(self):
        self.quiz.is_blocked = True
        self.quiz.save(update_fields=["is_blocked"])

        response = self.client.get(f"/api/section_one/{self.section.id}/")
        self.assertEqual(response.status_code, 200)

        quiz_data = response.json()["quiz"]
        self.assertTrue(quiz_data["is_accessible"])

        self.quiz.refresh_from_db()
        self.assertFalse(self.quiz.is_blocked)

    def test_section_quiz_returns_random_questions_count_with_options(self):
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 3",
            option1="A3",
            option2="B3",
            option3="C3",
            option4="D3",
            correct_answer="3",
        )
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 4",
            option1="A4",
            option2="B4",
            option3="C4",
            option4="D4",
            correct_answer="4",
        )

        response = self.client.get(f"/api/section_one/{self.section.id}/quiz/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["questions_count"], 2)
        self.assertEqual(data["actual_questions_count"], 2)
        self.assertEqual(len(data["questions"]), 2)

        for question in data["questions"]:
            self.assertEqual(len(question["options"]), 4)
            self.assertIn("option1", question)
            self.assertIn("option2", question)
            self.assertIn("option3", question)
            self.assertIn("option4", question)

    def test_section_quiz_submit_checks_only_returned_session_questions(self):
        extra_question = Question.objects.create(
            quiz=self.quiz,
            question="Savol 3",
            option1="A3",
            option2="B3",
            option3="C3",
            option4="D3",
            correct_answer="3",
        )

        response = self.client.get(f"/api/section_one/{self.section.id}/quiz/")
        self.assertEqual(response.status_code, 200)

        returned_questions = response.json()["questions"]
        returned_ids = [question["id"] for question in returned_questions]
        self.assertEqual(len(returned_ids), 2)

        correct_map = {
            self.question1.id: self.question1.correct_answer,
            self.question2.id: self.question2.correct_answer,
            extra_question.id: extra_question.correct_answer,
        }
        answers = [
            {"question_id": question_id, "answer": correct_map[question_id]}
            for question_id in reversed(returned_ids)
        ]

        submit_response = self.client.post(
            f"/api/section_one/{self.section.id}/submit_quiz/",
            {"answers": answers},
            format="json",
        )
        self.assertEqual(submit_response.status_code, 200)
        self.assertEqual(submit_response.json()["total_questions"], 2)
        self.assertEqual(submit_response.json()["correct_answers"], 2)
        self.assertTrue(submit_response.json()["is_passed"])

    def test_quiz_list_returns_quiz_objects_not_only_results(self):
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 3",
            option1="A3",
            option2="B3",
            option3="C3",
            option4="D3",
            correct_answer="3",
        )
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 4",
            option1="A4",
            option2="B4",
            option3="C4",
            option4="D4",
            correct_answer="4",
        )

        response = self.client.get("/api/quiz/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["id"], self.quiz.id)
        self.assertEqual(data[0]["section"], self.section.id)
        self.assertEqual(len(data[0]["questions"]), 2)

    def test_quiz_retrieve_returns_only_random_questions_count(self):
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 3",
            option1="A3",
            option2="B3",
            option3="C3",
            option4="D3",
            correct_answer="3",
        )
        Question.objects.create(
            quiz=self.quiz,
            question="Savol 4",
            option1="A4",
            option2="B4",
            option3="C4",
            option4="D4",
            correct_answer="4",
        )

        response = self.client.get(f"/api/quiz/{self.quiz.id}/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["id"], self.quiz.id)
        self.assertEqual(data["questions_count"], 2)
        self.assertEqual(data["actual_questions_count"], 2)
        self.assertEqual(len(data["questions"]), 2)

    def test_mark_as_watched_unlocks_next_video_and_sets_access_true(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()
        self.video2.is_blocked = True
        self.video2.save(update_fields=["is_blocked"])

        response = self.client.post(f"/api/videos/{self.video1.id}/mark_as_watched/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertTrue(data["success"])
        self.assertIsNotNone(data["data"]["next_video"])
        self.assertTrue(data["data"]["next_video"]["has_access"])

        self.video2.refresh_from_db()
        self.assertFalse(self.video2.is_blocked)

    def test_mark_as_watched_on_last_video_marks_section_complete_and_updates_course_progress(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()
        SectionProgress.objects.filter(user=self.user, section=self.section).delete()
        CourseProgress.objects.filter(user=self.user, course=self.course).delete()

        first_response = self.client.post(f"/api/videos/{self.video1.id}/mark_as_watched/")
        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(first_response.json()["data"]["section_progress"], 50)
        self.assertEqual(first_response.json()["data"]["course_progress"], 0)

        last_response = self.client.post(f"/api/videos/{self.video2.id}/mark_as_watched/")
        self.assertEqual(last_response.status_code, 200)
        self.assertEqual(last_response.json()["data"]["section_progress"], 100)
        self.assertEqual(last_response.json()["data"]["course_progress"], 50)

        section_progress = SectionProgress.objects.get(user=self.user, section=self.section)
        self.assertTrue(section_progress.is_completed)
        self.assertEqual(section_progress.score_percent, 100)

        course_progress = CourseProgress.objects.get(user=self.user, course=self.course)
        self.assertEqual(course_progress.progress_percent, 50)

    def test_video_progress_create_unlocks_next_video(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()
        self.video2.is_blocked = True
        self.video2.save(update_fields=["is_blocked"])

        VideoProgress.objects.create(
            user=self.user,
            video=self.video1,
            is_completed=True,
            completed_at=timezone.now(),
        )

        self.video2.refresh_from_db()
        self.assertFalse(self.video2.is_blocked)

    def test_vazifalar_access_requires_all_section_videos(self):
        self.assertTrue(can_start_vazifalar(self.user, self.section))

        VideoProgress.objects.filter(user=self.user, video=self.video2).delete()

        self.assertFalse(can_start_vazifalar(self.user, self.section))

    def test_passing_quiz_unlocks_next_section_and_first_video(self):
        section_response = self.client.get(f"/api/section_one/{self.section.id}/")
        questions = section_response.json()["quiz"]["questions"]
        self.assertEqual(len(questions), 2)

        response = self.client.post(
            f"/api/section_one/{self.section.id}/submit_quiz/",
            {
                "answers": [
                    {"question_id": self.question1.id, "answer": self.question1.correct_answer},
                    {"question_id": self.question2.id, "answer": self.question2.correct_answer},
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_passed"])

        self.next_section.refresh_from_db()
        self.next_video.refresh_from_db()
        self.assertFalse(self.next_section.is_blocked)
        self.assertFalse(self.next_video.is_blocked)
        self.assertTrue(
            SectionProgress.objects.filter(
                user=self.user,
                section=self.section,
                is_completed=True,
            ).exists()
        )

    def test_video_serializer_keeps_media_url_contract(self):
        response = self.client.get(f"/api/videos/{self.video1.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["video_file"],
            f"http://testserver{self.video1.video_file.url}",
        )

    def test_video_retrieve_rejects_locked_video(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()

        response = self.client.get(f"/api/videos/{self.video2.id}/")
        self.assertEqual(response.status_code, 403)

    def test_completed_video_stays_accessible_after_previous_video_progress_is_removed(self):
        VideoProgress.objects.filter(user=self.user, video=self.video1).delete()

        response = self.client.get(f"/api/videos/{self.video2.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_accessible"])
        self.assertEqual(
            response.json()["video_file"],
            f"http://testserver{self.video2.video_file.url}",
        )

    def test_video_stream_returns_partial_content_for_range_requests(self):
        response = self.client.get(
            f"/api/videos/{self.video1.id}/stream/",
            HTTP_RANGE="bytes=3-5",
        )
        self.assertEqual(response.status_code, 206)
        self.assertEqual(response["Accept-Ranges"], "bytes")
        self.assertEqual(response["Content-Range"], "bytes 3-5/10")
        self.assertEqual(response["Content-Length"], "3")
        self.assertEqual(b"".join(response.streaming_content), b"345")

    def test_video_stream_rejects_inaccessible_video(self):
        VideoProgress.objects.filter(user=self.user, video__section=self.section).delete()

        response = self.client.get(f"/api/videos/{self.video2.id}/stream/")
        self.assertEqual(response.status_code, 403)

    def test_media_url_returns_partial_content_for_admin_file_links(self):
        media_url = f"{settings.MEDIA_URL}{self.video1.video_file.name}"
        response = self.client.get(
            media_url,
            HTTP_RANGE="bytes=1-4",
        )
        self.assertEqual(response.status_code, 206)
        self.assertEqual(response["Accept-Ranges"], "bytes")
        self.assertEqual(response["Content-Range"], "bytes 1-4/10")
        self.assertEqual(b"".join(response.streaming_content), b"1234")


class UserOneApiTests(APITestCase):
    def setUp(self):
        self.group = Group.objects.create(name="SE-101")
        self.user = Users.objects.create_user(
            username="student-user-one",
            hemis_id="H-7777",
            password="test-pass-123",
            role="student",
            first_name="Ali",
            last_name="Karimov",
            group=self.group,
        )
        self.client.force_authenticate(self.user)

    def test_user_one_returns_group_name_instead_of_group_id(self):
        response = self.client.get("/api/user_one/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["id"], self.user.id)
        self.assertEqual(data[0]["group"], "SE-101")


class StudentListApiTests(APITestCase):
    def setUp(self):
        Users.objects.create_user(
            username="public-student",
            hemis_id="S-9001",
            password="test-pass-123",
            role="student",
            first_name="Public",
            last_name="Student",
            kurs="2",
        )
        Users.objects.create_user(
            username="public-teacher",
            hemis_id="T-9001",
            password="test-pass-123",
            role="teacher",
            first_name="Hidden",
            last_name="Teacher",
        )

    def test_scoped_students_endpoint_requires_login(self):
        response = self.client.get("/api/students/")
        self.assertEqual(response.status_code, 401)


class SwaggerSafeQuerysetTests(APITestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.admin = Users.objects.create_user(
            username="admin01",
            hemis_id="A-0001",
            password="test-pass-123",
            role="admin",
        )

    def _build_view(self, view_cls, user=None, params=None, swagger_fake_view=False):
        wsgi_request = self.factory.get("/api/test/", data=params or {})
        wsgi_request.user = user or AnonymousUser()

        view = view_cls()
        view.request = Request(wsgi_request)
        view.action = "list"
        view.kwargs = {}
        view.format_kwarg = None
        view.swagger_fake_view = swagger_fake_view
        return view

    def test_schema_related_querysets_return_none_for_anonymous_user(self):
        for view_cls in (
            CertificateViewSet,
            CategoryQuizViewSet,
            CategoryQuizQuestionViewSet,
            CategoryQuizGrantViewSet,
        ):
            view = self._build_view(view_cls)
            self.assertEqual(view.get_queryset().count(), 0)

    def test_schema_related_querysets_return_none_for_swagger_fake_view(self):
        for view_cls in (
            CertificateViewSet,
            CategoryQuizViewSet,
            CategoryQuizQuestionViewSet,
            CategoryQuizGrantViewSet,
        ):
            view = self._build_view(view_cls, user=self.admin, swagger_fake_view=True)
            self.assertEqual(view.get_queryset().count(), 0)


class MonitoringApiTests(APITestCase):
    def setUp(self):
        self.group = Group.objects.create(name="SE-401")
        self.admin = Users.objects.create_user(
            username="monitor-admin",
            hemis_id="A-4401",
            password="test-pass-123",
            role="admin",
        )
        self.teacher = Users.objects.create_user(
            username="monitor-teacher",
            hemis_id="T-4401",
            password="test-pass-123",
            role="teacher",
            first_name="Teacher",
            last_name="One",
        )
        self.other_teacher = Users.objects.create_user(
            username="monitor-teacher-2",
            hemis_id="T-4402",
            password="test-pass-123",
            role="teacher",
            first_name="Teacher",
            last_name="Two",
        )
        self.student = Users.objects.create_user(
            username="monitor-student",
            hemis_id="S-4401",
            password="test-pass-123",
            role="student",
            first_name="Ali",
            last_name="Valiyev",
            group=self.group,
        )
        self.other_student = Users.objects.create_user(
            username="monitor-student-2",
            hemis_id="S-4402",
            password="test-pass-123",
            role="student",
            first_name="Bek",
            last_name="Karimov",
        )

        self.category = Category.objects.create(title="Monitoring Category")
        self.course = Course.objects.create(
            title="Monitoring Course",
            category=self.category,
            author="Teacher One",
            small_description="Realtime course",
            is_blocked=False,
        )
        self.course.teacher.add(self.teacher)
        self.section = Section.objects.create(
            title="Monitoring Section",
            course=self.course,
            order=1,
            small_description="Section body",
            is_blocked=False,
        )
        self.video = Video.objects.create(
            title="Monitoring Video",
            section=self.section,
            order=1,
            is_blocked=False,
            small_description="Video body",
            video_file=SimpleUploadedFile("monitor.mp4", b"0123456789", content_type="video/mp4"),
        )
        VideoProgress.objects.create(
            user=self.student,
            video=self.video,
            is_completed=True,
            completed_at=timezone.now(),
        )
        self.quiz = Quiz.objects.create(
            section=self.section,
            is_blocked=False,
            time_limit=20,
            pass_percent=60,
            questions_count=2,
        )
        self.question1 = Question.objects.create(
            quiz=self.quiz,
            question="Monitoring Savol 1",
            option1="A",
            option2="B",
            option3="C",
            option4="D",
            correct_answer="1",
        )
        self.question2 = Question.objects.create(
            quiz=self.quiz,
            question="Monitoring Savol 2",
            option1="A2",
            option2="B2",
            option3="C2",
            option4="D2",
            correct_answer="2",
        )

        self.other_course = Course.objects.create(
            title="Other Teacher Course",
            category=self.category,
            author="Teacher Two",
            small_description="Other course",
            is_blocked=False,
        )
        self.other_course.teacher.add(self.other_teacher)
        self.other_section = Section.objects.create(
            title="Other Section",
            course=self.other_course,
            order=1,
            small_description="Other section",
            is_blocked=False,
        )
        self.other_video = Video.objects.create(
            title="Other Video",
            section=self.other_section,
            order=1,
            is_blocked=False,
            small_description="Other video body",
            video_file=SimpleUploadedFile("other.mp4", b"abcdefghij", content_type="video/mp4"),
        )

    def test_monitoring_heartbeat_tracks_multi_tab_and_admin_overview(self):
        self.client.force_authenticate(self.student)
        payload_one = {
            "client_session_id": "sess-1",
            "tab_id": "tab-1",
            "page": "video_detail",
            "activity_type": "video",
            "status": "watching",
            "course_id": self.course.id,
            "section_id": self.section.id,
            "video_id": self.video.id,
            "current_second": 45,
            "watch_percent": 33,
        }
        payload_two = {
            **payload_one,
            "tab_id": "tab-2",
            "current_second": 90,
            "watch_percent": 60,
        }

        response = self.client.post("/api/monitoring/heartbeat/", payload_one, format="json")
        self.assertEqual(response.status_code, 200)
        response = self.client.post("/api/monitoring/heartbeat/", payload_two, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(LivePresence.objects.filter(user=self.student, is_online=True).count(), 2)

        self.client.force_authenticate(self.admin)
        overview = self.client.get("/api/monitoring/admin-overview/")
        self.assertEqual(overview.status_code, 200)
        data = overview.json()
        self.assertEqual(data["active_students_last_60_minutes"], 1)
        self.assertEqual(data["currently_online_students"], 1)
        self.assertEqual(data["currently_watching_videos"], 2)
        self.assertEqual(data["multi_tab_students"][0]["user_id"], self.student.id)
        self.assertEqual(data["multi_tab_students"][0]["open_tabs"], 2)

    def test_admin_student_history_returns_current_activity_and_recent_actions(self):
        self.client.force_authenticate(self.student)
        self.client.post(
            "/api/monitoring/heartbeat/",
            {
                "client_session_id": "sess-history",
                "tab_id": "tab-history",
                "page": "video_detail",
                "activity_type": "video",
                "status": "watching",
                "course_id": self.course.id,
                "section_id": self.section.id,
                "video_id": self.video.id,
                "current_second": 15,
                "watch_percent": 10,
            },
            format="json",
        )
        self.client.post(
            "/api/monitoring/event/",
            {
                "event_type": "video_pause",
                "client_session_id": "sess-history",
                "tab_id": "tab-history",
                "page": "video_detail",
                "activity_type": "video",
                "status": "paused",
                "course_id": self.course.id,
                "section_id": self.section.id,
                "video_id": self.video.id,
                "current_second": 18,
                "watch_percent": 12,
            },
            format="json",
        )

        self.client.force_authenticate(self.admin)
        response = self.client.get(f"/api/monitoring/admin-student-history/?user_id={self.student.id}")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["user_id"], self.student.id)
        self.assertEqual(len(data["current_activity"]), 1)
        self.assertEqual(data["current_activity"][0]["video"], self.video.id)
        self.assertGreaterEqual(len(data["recent_actions"]), 2)
        self.assertEqual(data["recent_actions"][0]["event_type"], "video_pause")

    def test_course_views_ratings_and_recent_comments_appear_in_admin_insights(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f"/api/courses/{self.course.id}/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/videos/{self.video.id}/").status_code, 200)
        rating_response = self.client.post(
            "/api/ratings/",
            {"video": self.video.id, "rating": 5},
            format="json",
        )
        self.assertIn(rating_response.status_code, {200, 201})
        comment_response = self.client.post(
            "/api/comments/",
            {"video": self.video.id, "comment": "Zo'r tushuntirilgan video"},
            format="json",
        )
        self.assertEqual(comment_response.status_code, 201)

        self.assertTrue(ActivityEvent.objects.filter(user=self.student, event_type="course_open", course=self.course).exists())
        self.assertTrue(ActivityEvent.objects.filter(user=self.student, event_type="video_open", video=self.video).exists())
        self.assertTrue(ActivityEvent.objects.filter(user=self.student, event_type="rating_set", video=self.video).exists())
        self.assertTrue(ActivityEvent.objects.filter(user=self.student, event_type="comment_add", video=self.video).exists())
        self.assertEqual(VideoRating.objects.filter(video=self.video).count(), 1)
        self.assertEqual(Comment.objects.filter(video=self.video).count(), 1)

        self.client.force_authenticate(self.admin)
        insights_response = self.client.get("/api/monitoring/admin-course-insights/")
        self.assertEqual(insights_response.status_code, 200)
        insight = insights_response.json()["results"][0]
        self.assertEqual(insight["course_id"], self.course.id)
        self.assertEqual(insight["views_count"], 1)
        self.assertEqual(insight["avg_rating"], 5.0)
        self.assertEqual(insight["ratings_count"], 1)
        self.assertEqual(insight["latest_comments"][0]["comment"], "Zo'r tushuntirilgan video")

        overview = self.client.get("/api/monitoring/admin-overview/")
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.json()["recent_comments"][0]["comment"], "Zo'r tushuntirilgan video")

    def test_section_quiz_submit_creates_monitoring_event_with_score(self):
        self.client.force_authenticate(self.student)
        quiz_response = self.client.get(f"/api/section_one/{self.section.id}/quiz/")
        self.assertEqual(quiz_response.status_code, 200)
        questions = quiz_response.json()["questions"]
        answers = []
        correct_map = {
            self.question1.id: self.question1.correct_answer,
            self.question2.id: self.question2.correct_answer,
        }
        for question in questions:
            answers.append({"question_id": question["id"], "answer": correct_map[question["id"]]})

        submit_response = self.client.post(
            f"/api/section_one/{self.section.id}/submit_quiz/",
            {"answers": answers},
            format="json",
        )
        self.assertEqual(submit_response.status_code, 200)
        event = ActivityEvent.objects.filter(
            user=self.student,
            event_type="section_quiz_submit",
            section_quiz=self.quiz,
        ).latest("id")
        self.assertEqual(event.score_percent, 100)
        self.assertTrue(event.is_passed)
        self.assertEqual(event.metadata["correct_answers"], 2)
        self.assertEqual(event.metadata["total_questions"], 2)

    def test_teacher_live_students_is_scoped_to_teachers_courses(self):
        self.client.force_authenticate(self.student)
        self.client.post(
            "/api/monitoring/heartbeat/",
            {
                "client_session_id": "sess-teacher-1",
                "tab_id": "tab-teacher-1",
                "page": "video_detail",
                "activity_type": "video",
                "status": "watching",
                "course_id": self.course.id,
                "section_id": self.section.id,
                "video_id": self.video.id,
            },
            format="json",
        )

        self.client.force_authenticate(self.other_student)
        self.client.post(
            "/api/monitoring/heartbeat/",
            {
                "client_session_id": "sess-teacher-2",
                "tab_id": "tab-teacher-2",
                "page": "video_detail",
                "activity_type": "video",
                "status": "watching",
                "course_id": self.other_course.id,
                "section_id": self.other_section.id,
                "video_id": self.other_video.id,
            },
            format="json",
        )

        self.client.force_authenticate(self.teacher)
        teacher_response = self.client.get("/api/monitoring/teacher-live-students/")
        self.assertEqual(teacher_response.status_code, 200)
        teacher_data = teacher_response.json()
        self.assertEqual(teacher_data["count"], 1)
        self.assertEqual(teacher_data["results"][0]["actor"]["id"], self.student.id)

        self.client.force_authenticate(self.other_teacher)
        other_response = self.client.get("/api/monitoring/teacher-live-students/")
        self.assertEqual(other_response.status_code, 200)
        other_data = other_response.json()
        self.assertEqual(other_data["count"], 1)
        self.assertEqual(other_data["results"][0]["actor"]["id"], self.other_student.id)


class DashboardSummaryApiTests(APITestCase):
    def setUp(self):
        cache.clear()

        self.admin = Users.objects.create_user(
            username="admin-dashboard",
            hemis_id="ADM-DASH-1",
            password="test-pass-123",
            role="admin",
        )
        self.teacher = Users.objects.create_user(
            username="teacher-dashboard",
            hemis_id="TEA-DASH-1",
            password="test-pass-123",
            role="teacher",
            first_name="Ali",
            last_name="Valiyev",
            image="https://cdn.example.com/teachers/ali.png",
        )
        self.student = Users.objects.create_user(
            username="student-dashboard",
            hemis_id="STD-DASH-1",
            password="test-pass-123",
            role="student",
        )

        self.category = Category.objects.create(
            title="Backend",
            img=SimpleUploadedFile("category-cover.png", b"fake-category-image", content_type="image/png"),
        )
        self.course = Course.objects.create(
            title="Django Master",
            category=self.category,
            author="Ali Valiyev",
            small_description="Advanced Django course",
            img=SimpleUploadedFile("course-cover.png", b"fake-course-image", content_type="image/png"),
            is_blocked=False,
        )
        self.course.teacher.add(self.teacher)

        self.section = Section.objects.create(
            title="Kirish",
            course=self.course,
            order=1,
            small_description="Intro section",
            is_blocked=False,
        )
        self.video = Video.objects.create(
            title="1-dars",
            section=self.section,
            order=1,
            is_blocked=False,
            small_description="Lesson body",
            video_file=SimpleUploadedFile("lesson.mp4", b"0123456789", content_type="video/mp4"),
        )

        VideoRating.objects.create(video=self.video, user=self.student, rating=5)

    def test_admin_summary_returns_best_teacher_course_category_with_images(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/dashboard/admin-summary/")
        self.assertEqual(response.status_code, 200)

        leaderboard = response.json()["rating_leaderboard"]

        self.assertEqual(leaderboard["best_rated_teacher_by_count"]["teacher_id"], self.teacher.id)
        self.assertEqual(
            leaderboard["best_rated_teacher_by_count"]["teacher_image"],
            self.teacher.image,
        )
        self.assertEqual(leaderboard["top_teachers"][0]["ratings_img"], self.teacher.image)

        self.assertEqual(leaderboard["best_rated_course_by_count"]["course_id"], self.course.id)
        self.assertTrue(
            leaderboard["best_rated_course_by_count"]["course_img"].startswith("http://testserver/media/")
        )
        self.assertTrue(leaderboard["best_rated_course_by_count"]["course_img"].endswith("course-cover.png"))
        self.assertTrue(leaderboard["top_courses"][0]["course_img"].startswith("http://testserver/media/"))
        self.assertTrue(leaderboard["top_courses"][0]["course_img"].endswith("course-cover.png"))
        self.assertTrue(leaderboard["top_courses"][0]["category_img"].startswith("http://testserver/media/"))
        self.assertTrue(leaderboard["top_courses"][0]["category_img"].endswith("category-cover.png"))

        self.assertEqual(leaderboard["best_rated_category_by_count"]["category_id"], self.category.id)
        self.assertTrue(
            leaderboard["best_rated_category_by_count"]["category_img"].startswith("http://testserver/media/")
        )
        self.assertTrue(leaderboard["best_rated_category_by_count"]["category_img"].endswith("category-cover.png"))
        self.assertTrue(leaderboard["top_categories"][0]["category_img"].startswith("http://testserver/media/"))
        self.assertTrue(leaderboard["top_categories"][0]["category_img"].endswith("category-cover.png"))

    def test_admin_summary_includes_last_30_days_login_statistics(self):
        now = timezone.now()
        login_events = [
            (self.student, now),
            (self.student, now - timedelta(hours=1)),
            (self.teacher, now - timedelta(days=1)),
            (self.admin, now - timedelta(days=5)),
            (self.student, now - timedelta(days=31)),
        ]

        for user, created_at in login_events:
            event = ActivityEvent.objects.create(
                user=user,
                role_snapshot=user.role,
                event_type="login",
                source="backend",
                page="auth/login",
                status="online",
            )
            ActivityEvent.objects.filter(pk=event.pk).update(created_at=created_at)

        self.client.force_authenticate(self.admin)
        response = self.client.get("/api/dashboard/admin-summary/")
        self.assertEqual(response.status_code, 200)

        login_stats = response.json()["platform_kpi"]["login_activity_last_30_days"]
        series_by_date = {item["date"]: item for item in login_stats["series"]}
        today = timezone.localdate().isoformat()
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        five_days_ago = (timezone.localdate() - timedelta(days=5)).isoformat()
        thirty_one_days_ago = (timezone.localdate() - timedelta(days=31)).isoformat()

        self.assertEqual(login_stats["range_days"], 30)
        self.assertEqual(login_stats["total_logins"], 4)
        self.assertEqual(login_stats["unique_users"], 3)
        self.assertEqual(len(login_stats["series"]), 30)
        self.assertEqual(login_stats["peak_day"]["date"], today)
        self.assertEqual(login_stats["peak_day"]["logins"], 2)

        self.assertEqual(series_by_date[today]["logins"], 2)
        self.assertEqual(series_by_date[today]["unique_users"], 1)
        self.assertEqual(series_by_date[yesterday]["logins"], 1)
        self.assertEqual(series_by_date[five_days_ago]["logins"], 1)
        self.assertNotIn(thirty_one_days_ago, series_by_date)

        self.assertEqual(login_stats["role_breakdown"]["student"]["logins"], 2)
        self.assertEqual(login_stats["role_breakdown"]["teacher"]["logins"], 1)
        self.assertEqual(login_stats["role_breakdown"]["admin"]["logins"], 1)


@override_settings(
    CHANNEL_LAYERS={
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }
)
class CommentRealtimeApiTests(APITestCase):
    def setUp(self):
        self.user = Users.objects.create_user(
            username="comment-live-user",
            hemis_id="COMMENT-001",
            password="test-pass-123",
            role="student",
            image="https://example.com/avatar.jpg",
        )
        self.category = Category.objects.create(title="Realtime category")
        self.course = Course.objects.create(
            title="Realtime course",
            category=self.category,
            author="Teacher",
            small_description="Realtime course body",
            is_blocked=False,
        )
        self.section = Section.objects.create(
            title="Realtime section",
            course=self.course,
            order=1,
            small_description="Realtime section body",
            is_blocked=False,
        )
        self.video = Video.objects.create(
            title="Realtime video",
            section=self.section,
            order=1,
            is_blocked=False,
            small_description="Realtime video body",
            video_file=SimpleUploadedFile("realtime.mp4", b"0123456789", content_type="video/mp4"),
        )

    def test_comment_create_broadcasts_existing_serializer_shape(self):
        token = str(AccessToken.for_user(self.user))
        communicator = WebsocketCommunicator(
            application,
            f"/ws/comments/video/{self.video.id}/?token={token}",
        )

        connected, _ = async_to_sync(communicator.connect)()
        self.assertTrue(connected)
        self.assertEqual(async_to_sync(communicator.receive_json_from)()["type"], "connected")

        self.client.force_authenticate(self.user)
        response = self.client.post(
            "/api/comments/",
            {"video": self.video.id, "comment": "Realtime ishladi"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["user_image"], "https://example.com/avatar.jpg")

        event = async_to_sync(communicator.receive_json_from)()
        self.assertEqual(event["type"], "comment_created")
        self.assertEqual(event["comment"], response.json())

        async_to_sync(communicator.disconnect)()


class ResultsHistoryApiTests(APITestCase):
    def setUp(self):
        self.group = Group.objects.create(name="401-guruh")
        self.other_group = Group.objects.create(name="402-guruh")

        self.admin = Users.objects.create_user(
            username="admin-results",
            hemis_id="ADM-RESULT-1",
            password="test-pass-123",
            role="admin",
        )
        self.teacher = Users.objects.create_user(
            username="teacher-results",
            hemis_id="TEA-RESULT-1",
            password="test-pass-123",
            role="teacher",
            first_name="Ali",
            last_name="Olimov",
        )
        self.other_teacher = Users.objects.create_user(
            username="teacher-results-2",
            hemis_id="TEA-RESULT-2",
            password="test-pass-123",
            role="teacher",
            first_name="Vali",
            last_name="Karimov",
        )
        self.student = Users.objects.create_user(
            username="student-results-1",
            hemis_id="STD-RESULT-1",
            password="test-pass-123",
            role="student",
            first_name="Hasan",
            last_name="Nazarov",
            group=self.group,
        )
        self.student_two = Users.objects.create_user(
            username="student-results-2",
            hemis_id="STD-RESULT-2",
            password="test-pass-123",
            role="student",
            first_name="Husan",
            last_name="Nazarov",
            group=self.group,
        )
        self.other_student = Users.objects.create_user(
            username="student-results-3",
            hemis_id="STD-RESULT-3",
            password="test-pass-123",
            role="student",
            first_name="Dilshod",
            last_name="Qodirov",
            group=self.other_group,
        )

        self.category = Category.objects.create(title="Backend")
        self.other_category = Category.objects.create(title="Frontend")

        self.course = Course.objects.create(
            title="Django Pro",
            category=self.category,
            author="Ali Olimov",
            small_description="Advanced Django",
            is_blocked=False,
        )
        self.course.teacher.add(self.teacher)

        self.other_course = Course.objects.create(
            title="React Pro",
            category=self.other_category,
            author="Vali Karimov",
            small_description="Advanced React",
            is_blocked=False,
        )
        self.other_course.teacher.add(self.other_teacher)

        self.section = Section.objects.create(
            title="ORM",
            course=self.course,
            order=1,
            small_description="ORM section",
            is_blocked=False,
        )
        self.other_section = Section.objects.create(
            title="Hooks",
            course=self.other_course,
            order=1,
            small_description="Hooks section",
            is_blocked=False,
        )

        self.quiz = Quiz.objects.create(
            section=self.section,
            is_blocked=False,
            time_limit=20,
            pass_percent=60,
            questions_count=2,
        )
        self.other_quiz = Quiz.objects.create(
            section=self.other_section,
            is_blocked=False,
            time_limit=20,
            pass_percent=60,
            questions_count=2,
        )

        now = timezone.now()
        QuizResult.objects.create(
            user=self.student,
            quiz=self.quiz,
            total_questions=2,
            correct_answers=1,
            percent=50,
            is_passed=False,
            started_at=now - timedelta(minutes=15),
            finished_at=now - timedelta(minutes=14),
        )
        QuizResult.objects.create(
            user=self.student,
            quiz=self.quiz,
            total_questions=2,
            correct_answers=2,
            percent=100,
            is_passed=True,
            started_at=now - timedelta(minutes=10),
            finished_at=now - timedelta(minutes=9),
        )
        QuizResult.objects.create(
            user=self.student_two,
            quiz=self.quiz,
            total_questions=2,
            correct_answers=1,
            percent=50,
            is_passed=False,
            started_at=now - timedelta(minutes=8),
            finished_at=now - timedelta(minutes=7),
        )
        QuizResult.objects.create(
            user=self.other_student,
            quiz=self.other_quiz,
            total_questions=2,
            correct_answers=2,
            percent=100,
            is_passed=True,
            started_at=now - timedelta(minutes=6),
            finished_at=now - timedelta(minutes=5),
        )

        self.category_quiz = CategoryQuiz.objects.create(
            title="Backend umumiy test",
            category=self.category,
            teacher=self.teacher,
            is_blocked=False,
            pass_percent=60,
            time_limit_minutes=20,
            questions_count=10,
            max_attempts_per_user=10,
        )
        self.other_category_quiz = CategoryQuiz.objects.create(
            title="Frontend umumiy test",
            category=self.other_category,
            teacher=self.other_teacher,
            is_blocked=False,
            pass_percent=60,
            time_limit_minutes=20,
            questions_count=10,
            max_attempts_per_user=10,
        )

        CategoryQuizAttempt.objects.create(
            user=self.student,
            quiz=self.category_quiz,
            total_questions=10,
            correct_answers=6,
            percent=60,
            is_passed=True,
            time_exceeded=False,
            started_at=now - timedelta(minutes=13),
            finished_at=now - timedelta(minutes=12),
        )
        CategoryQuizAttempt.objects.create(
            user=self.student,
            quiz=self.category_quiz,
            total_questions=10,
            correct_answers=8,
            percent=80,
            is_passed=True,
            time_exceeded=False,
            started_at=now - timedelta(minutes=11),
            finished_at=now - timedelta(minutes=10),
        )
        CategoryQuizAttempt.objects.create(
            user=self.student_two,
            quiz=self.category_quiz,
            total_questions=10,
            correct_answers=7,
            percent=70,
            is_passed=True,
            time_exceeded=False,
            started_at=now - timedelta(minutes=9),
            finished_at=now - timedelta(minutes=8),
        )
        CategoryQuizAttempt.objects.create(
            user=self.other_student,
            quiz=self.other_category_quiz,
            total_questions=10,
            correct_answers=9,
            percent=90,
            is_passed=True,
            time_exceeded=False,
            started_at=now - timedelta(minutes=7),
            finished_at=now - timedelta(minutes=6),
        )

    def test_student_results_history_returns_all_attempts_grouped_by_course_and_category(self):
        self.client.force_authenticate(self.student)

        response = self.client.get("/api/results-history/student/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["scope"], "student")
        self.assertEqual(data["section_attempts_count"], 2)
        self.assertEqual(data["category_attempts_count"], 2)
        self.assertEqual(len(data["section_results"]), 1)
        self.assertEqual(len(data["category_results"]), 1)

        course_entry = data["section_results"][0]
        self.assertEqual(course_entry["course"]["id"], self.course.id)
        self.assertEqual(course_entry["attempts_count"], 2)
        self.assertEqual(len(course_entry["sections"]), 1)
        self.assertEqual(course_entry["sections"][0]["attempts_count"], 2)
        self.assertEqual(len(course_entry["sections"][0]["attempts"]), 2)
        self.assertEqual(course_entry["sections"][0]["best_percent"], 100.0)

        category_entry = data["category_results"][0]
        self.assertEqual(category_entry["category"]["id"], self.category.id)
        self.assertEqual(category_entry["attempts_count"], 2)
        self.assertEqual(len(category_entry["quizzes"]), 1)
        self.assertEqual(category_entry["quizzes"][0]["attempts_count"], 2)
        self.assertEqual(len(category_entry["quizzes"][0]["attempts"]), 2)
        self.assertEqual(category_entry["quizzes"][0]["best_percent"], 80.0)

    def test_teacher_results_history_returns_all_students_attempts_for_owned_content(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.get("/api/results-history/teacher/")
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["scope"], "teacher")
        self.assertEqual(data["section_attempts_count"], 3)
        self.assertEqual(data["category_attempts_count"], 3)
        self.assertEqual(len(data["section_results"]), 1)
        self.assertEqual(len(data["category_results"]), 1)

        course_entry = data["section_results"][0]
        self.assertEqual(course_entry["course"]["id"], self.course.id)
        self.assertEqual(course_entry["students_count"], 2)
        self.assertEqual(course_entry["attempts_count"], 3)

        section_entry = course_entry["sections"][0]
        self.assertEqual(section_entry["students_count"], 2)
        self.assertEqual(section_entry["attempts_count"], 3)
        students = {item["student"]["id"]: item for item in section_entry["students"]}
        self.assertEqual(students[self.student.id]["attempts_count"], 2)
        self.assertEqual(students[self.student_two.id]["attempts_count"], 1)

        category_entry = data["category_results"][0]
        self.assertEqual(category_entry["students_count"], 2)
        self.assertEqual(category_entry["attempts_count"], 3)
        quiz_entry = category_entry["quizzes"][0]
        self.assertEqual(quiz_entry["students_count"], 2)
        self.assertEqual(quiz_entry["attempts_count"], 3)

    def test_admin_results_history_supports_filters_and_source_switch(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            f"/api/results-history/admin/?student_id={self.student.id}&source=category"
        )
        self.assertEqual(response.status_code, 200)

        data = response.json()
        self.assertEqual(data["scope"], "admin")
        self.assertEqual(data["section_attempts_count"], 0)
        self.assertEqual(data["category_attempts_count"], 2)
        self.assertEqual(data["section_results"], [])
        self.assertEqual(len(data["category_results"]), 1)

        category_entry = data["category_results"][0]
        self.assertEqual(category_entry["students_count"], 1)
        quiz_entry = category_entry["quizzes"][0]
        self.assertEqual(quiz_entry["students_count"], 1)
        self.assertEqual(quiz_entry["attempts_count"], 2)
        self.assertEqual(quiz_entry["students"][0]["student"]["id"], self.student.id)


class StudentAccountRecoveryApiTests(APITestCase):
    def setUp(self):
        self.student = Users.objects.create_user(
            username="student-recovery",
            hemis_id="REC-1001",
            password="old-pass-123",
            role="student",
            first_name="Zafar",
            last_name="Karimov",
            birth_date=date(2002, 5, 17),
        )

    def test_recover_hemis_id_by_birth_date(self):
        response = self.client.post(
            "/api/auth/recover-hemis-id/",
            {"birth_date": "2002-05-17"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["hemis_id"], self.student.hemis_id)

    def test_reset_password_requires_matching_birth_date(self):
        response = self.client.post(
            "/api/auth/reset-password/",
            {
                "hemis_id": self.student.hemis_id,
                "birth_date": "2002-05-16",
                "new_password": "YangiParol-123",
                "confirm_password": "YangiParol-123",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.student.refresh_from_db()
        self.assertTrue(check_password("old-pass-123", self.student.password))

    def test_reset_password_updates_password_when_birth_date_matches(self):
        response = self.client.post(
            "/api/auth/reset-password/",
            {
                "hemis_id": self.student.hemis_id,
                "birth_date": "2002-05-17",
                "new_password": "YangiParol-123",
                "confirm_password": "YangiParol-123",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)

        self.student.refresh_from_db()
        self.assertTrue(check_password("YangiParol-123", self.student.password))
