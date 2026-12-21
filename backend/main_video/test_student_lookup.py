from datetime import date

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from .models import Group, Users


@override_settings(CACHES={"default": {
    "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    "LOCATION": "student-lookup-tests",
}})
class PublicStudentLookupTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.group = Group.objects.create(name="401")
        other_group = Group.objects.create(name="402")
        cls.student = Users.objects.create_user(
            username="lookup-student", hemis_id="LOOKUP-401", password="Lookup123!",
            first_name="Ali", last_name="Ubaydullayev", role="student",
            group=cls.group, kurs="4-kurs", birth_date=date(2002, 5, 17),
        )
        cls.legacy_student = Users.objects.create_user(
            username="legacy-student", hemis_id="LOOKUP-402", first_name="Diyor",
            last_name="Karimov", role="student", group=other_group, kurs="4",
        )
        Users.objects.create_user(
            username="third-course", hemis_id="LOOKUP-301", first_name="Bobur",
            role="student", group=cls.group, kurs="3-kurs",
        )
        cls.inactive = Users.objects.create_user(
            username="inactive-student", hemis_id="LOOKUP-INACTIVE", first_name="Ali",
            role="student", kurs="4-kurs", is_active=False, birth_date=date(2002, 5, 17),
        )
        cls.teacher = Users.objects.create_user(
            username="lookup-teacher", hemis_id="LOOKUP-TEACHER", first_name="Ali",
            role="teacher", kurs="4-kurs", birth_date=date(2002, 5, 17),
        )

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def verify(self, student_id=None, day="17", **extra):
        return self.client.post("/api/students/public/verify/", {
            "student_id": self.student.pk if student_id is None else student_id,
            "date_of_birth": day,
        }, format="json", **extra)

    def test_course_search_is_public_and_supports_both_course_formats(self):
        for kurs in ("4-kurs", "4"):
            with self.subTest(kurs=kurs):
                response = self.client.get("/api/students/public/", {"kurs": kurs})
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual({row["id"] for row in response.data}, {
                    self.student.pk, self.legacy_student.pk,
                })
                for row in response.data:
                    self.assertEqual(set(row), {
                        "id", "first_name", "last_name", "third_name", "group",
                        "kurs", "avg_mark", "image",
                    })

    def test_name_group_and_course_filters_are_combined(self):
        for filters, expected in (
            ({"search": " Ali "}, [self.student.pk]),
            ({"search": "Ubayd", "group": "401", "kurs": "4-kurs"}, [self.student.pk]),
            ({"group": "402", "kurs": "4-kurs"}, [self.legacy_student.pk]),
            ({"search": "Ali", "group": "402"}, []),
        ):
            with self.subTest(filters=filters):
                response = self.client.get("/api/students/public/", filters)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual([row["id"] for row in response.data], expected)

    def test_empty_or_too_short_search_returns_no_cards(self):
        for filters in ({}, {"search": "A"}, {"search": " ", "group": " "}):
            with self.subTest(filters=filters):
                response = self.client.get("/api/students/public/", filters)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, [])

    def test_stale_bearer_token_does_not_block_login_lookup(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer expired-token")
        response = self.client.get("/api/students/public/", {"kurs": "4-kurs"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.verify().status_code, 200)

    def test_matching_birth_day_reveals_only_selected_student_without_login_tokens(self):
        tokens_before = OutstandingToken.objects.count()
        response = self.verify()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["verified"])
        self.assertEqual(response.data["student"]["hemis_id"], self.student.hemis_id)
        self.assertEqual(response.data["student"]["id"], self.student.pk)
        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)
        self.assertNotIn("birth_date", response.data["student"])
        self.assertEqual(OutstandingToken.objects.count(), tokens_before)

    def test_failed_verification_does_not_reveal_hemis_id(self):
        for index, (student_id, day) in enumerate((
            (self.student.pk, "18"), (self.student.pk, ""),
            (self.teacher.pk, "17"), (self.inactive.pk, "17"),
            (999999, "17"), (self.legacy_student.pk, "17"),
        )):
            with self.subTest(student_id=student_id, day=day):
                response = self.verify(student_id, day, REMOTE_ADDR=f"192.0.2.{index + 1}")
                self.assertEqual(response.status_code, 400, response.data)
                self.assertNotIn("hemis_id", response.data)
                self.assertNotIn("student", response.data)

    def test_birth_verification_requires_student_id(self):
        response = self.client.post("/api/students/public/verify/", {
            "date_of_birth": "17",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertNotIn("hemis_id", response.data)

    def test_birth_verification_is_limited_to_five_attempts_per_minute(self):
        for _ in range(5):
            self.assertEqual(self.verify(day="18").status_code, 400)
        response = self.verify()
        self.assertEqual(response.status_code, 429, response.data)
        self.assertGreater(int(response["Retry-After"]), 0)
        self.assertNotIn("hemis_id", response.data)

    def test_public_search_has_a_separate_rate_limit(self):
        for _ in range(60):
            self.assertEqual(self.client.get("/api/students/public/", {"search": "Ali"}).status_code, 200)
        self.assertEqual(self.client.get("/api/students/public/", {"search": "Ali"}).status_code, 429)
        self.assertEqual(self.verify().status_code, 200)

    def test_scoped_student_list_and_admin_recovery_stay_protected(self):
        self.assertEqual(self.client.get("/api/students/").status_code, 401)
        self.assertEqual(self.client.post("/api/students/verify/", {}).status_code, 401)
        self.assertEqual(self.client.post("/api/students/change-password/", {}).status_code, 401)
        self.assertEqual(self.client.post("/api/auth/reset-password/", {}).status_code, 401)
        self.client.force_authenticate(self.student)
        response = self.client.get("/api/students/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.data], [self.student.pk])
        self.assertEqual(self.client.post("/api/students/change-password/", {}).status_code, 403)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password("Lookup123!"))
