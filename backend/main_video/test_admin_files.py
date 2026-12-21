import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image
from django.contrib import admin
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase, override_settings
from django.urls import reverse

from core.admin_files import ProjectAdminFileWidget
from live_quiz.admin import LiveQuizQuestionInline
from live_quiz.models import LiveQuiz
from .models import Category, Course, Section, Users, Video


def uploaded_image(name="cover.png"):
    content = BytesIO()
    Image.new("RGB", (4, 4), "blue").save(content, format="PNG")
    return SimpleUploadedFile(name, content.getvalue(), content_type="image/png")


class AdminFileTests(TestCase):
    def setUp(self):
        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        override = override_settings(MEDIA_ROOT=self.media.name, DEMO_MODE=True)
        override.enable()
        self.addCleanup(override.disable)
        self.user = Users.objects.create_superuser(
            username="file-admin", hemis_id="file-admin", password="LocalTest123!", role="admin",
        )
        self.client.force_login(self.user)
        self.category = Category.objects.create(title="Category")
        self.course = Course.objects.create(
            title="Course", author="Author", category=self.category,
            small_description="Description", img=uploaded_image("old.png"),
        )
        self.old_path = Path(self.course.img.path)
        self.course_url = reverse("admin:main_video_course_change", args=[self.course.pk])

    def course_payload(self, **changes):
        payload = {
            "title": self.course.title, "author": self.course.author,
            "category": self.category.pk, "small_description": self.course.small_description,
            "sections-TOTAL_FORMS": "0", "sections-INITIAL_FORMS": "0",
            "sections-MIN_NUM_FORMS": "0", "sections-MAX_NUM_FORMS": "1000",
            "_save": "Save",
        }
        payload.update(changes)
        return payload

    def test_admin_renders_file_actions_and_widget_assets(self):
        response = self.client.get(self.course_url)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Faylni o‘chirish")
        self.assertContains(response, 'type="button" class="project-file-remove"')
        self.assertContains(response, "main_video/admin_files.js")
        self.assertContains(response, "main_video/admin_files.css")

    def test_replace_image_with_clear_selected_prioritizes_new_upload(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(self.course_url, self.course_payload(
                img=uploaded_image("new.png"), **{"img-clear": "on"},
            ))
        self.assertEqual(response.status_code, 302)
        self.course.refresh_from_db()
        self.assertTrue(self.course.img.name.endswith("new.png"))
        self.assertTrue(Path(self.course.img.path).is_file())
        self.assertFalse(self.old_path.exists())

    def test_clear_removes_only_file_after_save(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(self.course_url, self.course_payload(**{"img-clear": "on"}))
        self.assertEqual(response.status_code, 302)
        self.course.refresh_from_db()
        self.assertFalse(self.course.img)
        self.assertEqual(self.course.title, "Course")
        self.assertFalse(self.old_path.exists())

    def test_shared_file_is_kept_for_other_record(self):
        self.category.img = self.course.img.name
        self.category.save(update_fields=["img"])
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(self.course_url, self.course_payload(**{"img-clear": "on"}))
        self.assertEqual(response.status_code, 302)
        self.assertTrue(self.old_path.exists())
        self.category.refresh_from_db()
        self.assertEqual(Path(self.category.img.path), self.old_path)

    def test_invalid_image_keeps_original_file_and_record(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(self.course_url, self.course_payload(
                img=SimpleUploadedFile("broken.png", b"invalid image", content_type="image/png"),
            ))
        self.assertEqual(response.status_code, 200)
        self.course.refresh_from_db()
        self.assertEqual(Path(self.course.img.path), self.old_path)
        self.assertTrue(self.old_path.exists())

    def test_inline_video_can_be_cleared_without_deleting_lesson(self):
        section = Section.objects.create(title="Section", course=self.course, small_description="Description")
        video = Video.objects.create(
            title="Lesson", section=section, small_description="Description",
            video_file=SimpleUploadedFile("lesson.mp4", b"local file", content_type="video/mp4"),
        )
        video_path = Path(video.video_file.path)
        payload = {
            "title": section.title, "course": self.course.pk,
            "small_description": section.small_description, "order": section.order,
            "videos-TOTAL_FORMS": "1", "videos-INITIAL_FORMS": "1",
            "videos-MIN_NUM_FORMS": "0", "videos-MAX_NUM_FORMS": "1000",
            "videos-0-id": video.pk, "videos-0-section": section.pk,
            "videos-0-title": video.title, "videos-0-small_description": video.small_description,
            "videos-0-order": video.order, "videos-0-video_file-clear": "on",
            "missiyas-TOTAL_FORMS": "0", "missiyas-INITIAL_FORMS": "0",
            "missiyas-MIN_NUM_FORMS": "0", "missiyas-MAX_NUM_FORMS": "1000",
            "_save": "Save",
        }
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(reverse("admin:main_video_section_change", args=[section.pk]), payload)
        self.assertEqual(response.status_code, 302, (
            response.context["adminform"].form.errors,
            [(inline.formset.prefix, inline.formset.errors, inline.formset.non_form_errors())
             for inline in response.context["inline_admin_formsets"]],
        ) if response.status_code == 200 else "")
        video.refresh_from_db()
        self.assertFalse(video.video_file)
        self.assertEqual(video.title, "Lesson")
        self.assertFalse(video_path.exists())

    def test_nested_live_quiz_images_use_same_controls(self):
        request = RequestFactory().get("/admin/")
        request.user = self.user
        inline = LiveQuizQuestionInline(LiveQuiz, admin.site)
        image_field = inline.formfield_for_dbfield(inline.model._meta.get_field("image"), request)
        self.assertIsInstance(image_field.widget, ProjectAdminFileWidget)
        self.assertIn("main_video/admin_files.js", str(image_field.widget.media))
