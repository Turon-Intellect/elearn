from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from main_video.models import Category, Course, Group, LessonResource, Missiya, Section, Users, Vazifa_bajarish, Video
from intellect.models import AssignmentPolicy, CourseAudience, MaterialPublication


class ProfileDeliveryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.group = Group.objects.create(name="Delivery group")
        cls.student = Users.objects.create_user(username="recipient", hemis_id="recipient", group=cls.group)
        cls.other = Users.objects.create_user(username="peer", hemis_id="peer", group=cls.group)
        cls.teacher = Users.objects.create_user(username="sender", hemis_id="sender", role="teacher", first_name="Ali")
        category = Category.objects.create(title="Inbox subject")
        cls.course = Course.objects.create(title="Assigned course", category=category)
        cls.course.teacher.add(cls.teacher)
        CourseAudience.objects.create(course=cls.course).groups.add(cls.group)
        cls.section = Section.objects.create(course=cls.course, title="Assignment topic")
        cls.video = Video.objects.create(section=cls.section, title="Material lesson")
        cls.direct = Missiya.objects.create(section=cls.section, description="Individual exercise")
        AssignmentPolicy.objects.create(assignment=cls.direct, author=cls.teacher,
            due_at=timezone.now() - timedelta(days=1)).students.add(cls.student)
        cls.group_task = Missiya.objects.create(section=cls.section, description="Group exercise")
        AssignmentPolicy.objects.create(assignment=cls.group_task, author=cls.teacher).groups.add(cls.group)
        cls.other_task = Missiya.objects.create(section=cls.section, description="Another person's exercise")
        AssignmentPolicy.objects.create(assignment=cls.other_task, author=cls.teacher).students.add(cls.other)
        cls.direct_material = LessonResource.objects.create(video=cls.video, title="Personal notes", kind="lecture", lecture_text="Read these notes")
        MaterialPublication.objects.create(resource=cls.direct_material, author=cls.teacher, status="published").students.add(cls.student)
        cls.group_material = LessonResource.objects.create(video=cls.video, title="Group reading", kind="lecture", lecture_text="Group notes")
        MaterialPublication.objects.create(resource=cls.group_material, author=cls.teacher, status="published").groups.add(cls.group)
        other_material = LessonResource.objects.create(video=cls.video, title="Private peer notes", kind="lecture", lecture_text="Other notes")
        MaterialPublication.objects.create(resource=other_material, author=cls.teacher, status="published").students.add(cls.other)
        draft = LessonResource.objects.create(video=cls.video, title="Draft notes", kind="lecture", lecture_text="Draft")
        MaterialPublication.objects.create(resource=draft, author=cls.teacher, status="draft").students.add(cls.student)

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.student)

    def test_profile_assignments_only_include_user_and_group_recipients(self):
        response = self.api.get("/api/intellect/assignments/?page_size=12")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual({row["id"] for row in response.data["results"]}, {self.direct.pk, self.group_task.pk})
        direct = next(row for row in response.data["results"] if row["id"] == self.direct.pk)
        self.assertEqual(direct["course_title"], self.course.title)
        self.assertEqual(direct["section_title"], self.section.title)
        self.assertEqual(direct["author_name"], "Ali")
        self.assertTrue(direct["is_overdue"])
        self.assertIsNone(direct["submission"])

    def test_submission_status_does_not_expose_another_students_work(self):
        Vazifa_bajarish.objects.create(missiya=self.group_task, user=self.other, description="Peer answer", is_approved=True, score=99)
        mine = Vazifa_bajarish.objects.create(missiya=self.direct, user=self.student, description="My answer", is_approved=True, score=85)
        response = self.api.get("/api/intellect/assignments/")
        records = {row["id"]: row for row in response.data["results"]}
        self.assertEqual(records[self.direct.pk]["submission"]["id"], mine.pk)
        self.assertEqual(records[self.direct.pk]["submission"]["score"], 85)
        self.assertFalse(records[self.direct.pk]["is_overdue"])
        self.assertIsNone(records[self.group_task.pk]["submission"])

    def test_received_materials_exclude_other_recipients_and_drafts(self):
        response = self.api.get("/api/intellect/materials/?page_size=12")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual({row["id"] for row in response.data["results"]}, {self.direct_material.pk, self.group_material.pk})
        direct = next(row for row in response.data["results"] if row["id"] == self.direct_material.pk)
        self.assertEqual(direct["lecture_text"], "Read these notes")
        self.assertEqual(direct["course_title"], self.course.title)
        self.assertEqual(direct["author_name"], "Ali")

    def test_search_and_pagination_keep_recipient_scope(self):
        response = self.api.get("/api/intellect/assignments/?search=Individual&page_size=1")
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], self.direct.pk)
        response = self.api.get("/api/intellect/materials/?search=Private")
        self.assertEqual(response.data["count"], 0)

    def test_anonymous_and_unassigned_users_cannot_read_deliveries(self):
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get("/api/intellect/assignments/").status_code, 401)
        self.assertEqual(self.api.get("/api/intellect/materials/").status_code, 401)
        stranger = Users.objects.create_user(username="outsider", hemis_id="outsider")
        self.api.force_authenticate(stranger)
        self.assertEqual(self.api.get("/api/intellect/assignments/").data["count"], 0)
        self.assertEqual(self.api.get("/api/intellect/materials/").data["count"], 0)
