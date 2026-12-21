import tempfile
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework_simplejwt.tokens import AccessToken

from intellect.models import CourseAudience
from .models import Category, Course, Section, Users, Video, VideoRating
from .serializers import CategoryMainSerializer


class LessonNavigationTests(TestCase):
    def setUp(self):
        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        config = override_settings(MEDIA_ROOT=Path(self.media.name))
        config.enable()
        self.addCleanup(config.disable)
        self.student = Users.objects.create_user(username="learner", hemis_id="learner")
        self.other = Users.objects.create_user(username="other", hemis_id="other")
        self.teacher = Users.objects.create_user(username="teacher", hemis_id="teacher", role="teacher")
        self.admin = Users.objects.create_user(username="admin", hemis_id="admin", role="admin")
        self.category = Category.objects.create(title="Subject")
        self.course = Course.objects.create(title="Assigned course", category=self.category,
            img=SimpleUploadedFile("cover.png", b"local course cover", content_type="image/png"))
        self.course.teacher.add(self.teacher)
        self.foreign = Course.objects.create(title="Other course", category=self.category)
        CourseAudience.objects.create(course=self.course).students.add(self.student)
        CourseAudience.objects.create(course=self.foreign).students.add(self.other)
        self.section = Section.objects.create(title="First topic", course=self.course)
        self.video = Video.objects.create(title="First lesson", section=self.section,
            video_file=SimpleUploadedFile("lesson.mp4", b"local video bytes", content_type="video/mp4"))
        VideoRating.objects.create(user=self.student, video=self.video, rating=4)
        foreign_section = Section.objects.create(title="Other topic", course=self.foreign)
        foreign_video = Video.objects.create(title="Other lesson", section=foreign_section, video_file="foreign.mp4")
        VideoRating.objects.create(user=self.other, video=foreign_video, rating=2)
        self.client = APIClient()

    def test_lesson_category_list_works_for_all_roles(self):
        for user, expected_rating in ((self.student, 4), (self.teacher, 4), (self.admin, 3)):
            with self.subTest(role=user.role):
                self.client.force_authenticate(user)
                response = self.client.get("/api/category_main/")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data[0]["average_rating"], expected_rating)

    def test_nested_course_list_does_not_expose_foreign_courses(self):
        self.client.force_authenticate(self.student)
        response = self.client.get("/api/categories/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data[0]["courses"]], [self.course.pk])

    def test_course_and_lesson_routes_work_and_keep_access_boundaries(self):
        self.client.force_authenticate(self.student)
        for url in ("/api/course_main/", "/api/courses/", "/api/sections/", "/api/section_one/", "/api/videos/"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.get(f"/api/course_main/{self.foreign.pk}/").status_code, 404)

    def test_rating_without_request_has_no_private_course_data(self):
        self.assertEqual(CategoryMainSerializer(self.category).data["average_rating"], 0)

    def test_existing_bearer_session_restores_cookie_for_course_images(self):
        token = str(AccessToken.for_user(self.student))
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + token)
        response = self.client.get("/api/course_main/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("elearn_media", response.cookies)
        self.assertTrue(response.cookies["elearn_media"]["httponly"])
        self.assertEqual(response.cookies["elearn_media"]["samesite"], "Strict")
        self.client.credentials()
        image = self.client.get(self.course.img.url)
        self.assertEqual(image.status_code, 200)
        self.assertEqual(b"".join(image.streaming_content), b"local course cover")
        video = self.client.get(self.video.video_file.url, HTTP_RANGE="bytes=0-4")
        self.assertEqual(video.status_code, 206)
        self.assertEqual(b"".join(video.streaming_content), b"local")
        self.assertEqual(APIClient().get(self.video.video_file.url).status_code, 403)

    def test_media_cookie_cannot_authorize_an_api_write(self):
        self.client.cookies["elearn_media"] = str(AccessToken.for_user(self.student))
        self.assertEqual(self.client.post("/api/course_main/", {"title": "Forbidden"}).status_code, 401)

    def test_token_expiry_during_api_response_does_not_cause_500(self):
        from intellect.media_access import MediaSessionCookieMiddleware
        request = APIRequestFactory().get("/api/course_main/")
        request.user = self.student
        request.auth = AccessToken.for_user(self.student)
        request.auth["exp"] = int(timezone.now().timestamp()) - 1
        response = MediaSessionCookieMiddleware(lambda request: HttpResponse(status=200))(request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.cookies["elearn_media"]["max-age"], 0)
