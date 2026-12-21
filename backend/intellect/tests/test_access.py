from django.test import TestCase
from rest_framework.test import APIClient
from main_video.models import Category, Course, Group, Users
from intellect.access import can_manage_course, visible_courses, visible_groups, visible_students
from intellect.models import CourseAudience, StaffScope


class ScopeTests(TestCase):
    def setUp(self):
        self.g1 = Group.objects.create(name="Scoped-1")
        self.g2 = Group.objects.create(name="Scoped-2")
        self.student = Users.objects.create_user(username="s1", hemis_id="s1", role="student", group=self.g1)
        self.other = Users.objects.create_user(username="s2", hemis_id="s2", role="student", group=self.g2)
        self.teacher = Users.objects.create_user(username="t1", hemis_id="t1", role="teacher")
        self.leader = Users.objects.create_user(username="l1", hemis_id="l1", role="leader")
        category = Category.objects.create(title="Scoped subject")
        self.course = Course.objects.create(title="Assigned", category=category)
        self.foreign = Course.objects.create(title="Other", category=category)
        self.course.teacher.add(self.teacher)
        CourseAudience.objects.create(course=self.course).groups.add(self.g1)
        CourseAudience.objects.create(course=self.foreign).groups.add(self.g2)
        StaffScope.objects.create(user=self.leader).groups.add(self.g1)

    def test_student_course_scope_is_explicit(self):
        self.assertEqual(list(visible_courses(self.student)), [self.course])
        self.assertFalse(visible_courses(self.student).filter(pk=self.foreign.pk).exists())

    def test_teacher_cannot_manage_a_foreign_course(self):
        self.assertTrue(can_manage_course(self.teacher, self.course))
        self.assertFalse(can_manage_course(self.teacher, self.foreign))
        self.assertEqual(list(visible_students(self.teacher)), [self.student])

    def test_leader_is_limited_to_assigned_groups(self):
        self.assertEqual(list(visible_groups(self.leader)), [self.g1])
        self.assertEqual(list(visible_students(self.leader)), [self.student])
        self.assertEqual(list(visible_courses(self.leader)), [self.course])

    def test_new_student_without_assignment_has_no_courses(self):
        newcomer = Users.objects.create_user(username="new", hemis_id="new", role="student")
        self.assertFalse(visible_courses(newcomer).exists())


class ProfileBoundaryTests(TestCase):
    def setUp(self):
        self.student = Users.objects.create_user(username="self", hemis_id="self", role="student")
        self.client = APIClient()
        self.client.force_authenticate(self.student)

    def test_student_cannot_promote_self_via_profile(self):
        result = self.client.patch("/api/user_one/me/", {"role": "admin", "is_superuser": True}, format="json")
        self.assertEqual(result.status_code, 400)
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, "student")
        self.assertFalse(self.student.is_superuser)

    def test_student_cannot_list_or_edit_users(self):
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.assertEqual(self.client.patch(f"/api/users/{self.student.pk}/", {"role": "admin"}).status_code, 403)
