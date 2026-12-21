import io
import os
import hashlib
import tempfile
import uuid
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from main_video.models import Category, Course, Group, Section, Video, VideoProgress, Quiz, Question, Users, QuizResult
from intellect.models import CourseAudience, StaffScope, ExamSession, ProctoringEvent, ProctorEventReceipt, ProctorReviewDecision, ProctorEvidence, ExamCameraConsent, AuditLog
from intellect.proctor_camera import analyze_frame
from intellect.proctoring import guard_legacy_submission

ROOT = Path(__file__).resolve().parents[2]

def jpeg(color="white", size=(640, 480)):
    data = io.BytesIO()
    Image.new("RGB", size, color).save(data, "JPEG")
    return data.getvalue()

@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"], FACE_ID_TESTS_ENABLED=False)
class ProctorReviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.group = Group.objects.create(name="101-guruh")
        cls.foreign_group = Group.objects.create(name="202-guruh")
        def user(name, role, group=None):
            return Users.objects.create_user(username=name, hemis_id=name, role=role, group=group, password="LocalTestOnly123!")
        cls.student = user("learner", "student", cls.group)
        cls.student.first_name, cls.student.last_name = "Ali", "Valiyev"
        cls.student.save()
        cls.other = user("other", "student", cls.foreign_group)
        cls.teacher = user("reviewer", "teacher")
        cls.foreign_teacher = user("foreign", "teacher")
        cls.admin = user("administrator", "admin")
        cls.leader = user("leader", "leader")
        StaffScope.objects.create(user=cls.leader).groups.add(cls.group)
        category = Category.objects.create(title="Axborot")
        cls.course = Course.objects.create(title="Tarmoq xavfsizligi", category=category)
        cls.course.teacher.add(cls.teacher)
        cls.audience = CourseAudience.objects.create(course=cls.course)
        cls.audience.groups.add(cls.group)
        cls.section = Section.objects.create(title="Tarmoq testi", course=cls.course)
        cls.video = Video.objects.create(section=cls.section, title="Dars")
        VideoProgress.objects.create(user=cls.student, video=cls.video, is_completed=True)
        cls.quiz = Quiz.objects.create(section=cls.section, is_blocked=False, questions_count=2)
        for i in range(2):
            Question.objects.create(quiz=cls.quiz, question=f"Savol {i}", option1="A", option2="B", option3="C", option4="D", correct_answer="1")

    def setUp(self):
        cache.clear()
        self.api = APIClient()
        self.api.force_authenticate(self.student)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        config = override_settings(BASE_DIR=Path(self.tmp.name), MEDIA_ROOT=str(Path(self.tmp.name) / "media"))
        config.enable()
        self.addCleanup(config.disable)
        from core.proctor_storage import ProctorEvidenceStorage
        field = ProctorEvidence._meta.get_field("image")
        previous = field.storage
        with override_settings(BASE_DIR=Path(self.tmp.name)):
            field.storage = ProctorEvidenceStorage()
        self.addCleanup(setattr, field, "storage", previous)

    def post(self, path, data=None):
        return self.api.post("/api/intellect/" + path, data or {}, format="json")

    def start(self, **policy):
        self.audience.security_policy = policy
        self.audience.save()
        data = {"source": "section", "source_id": self.quiz.pk, "consent": True}
        if policy.get("camera_enabled"):
            data.update(camera_consent=True, camera_permission_granted=True, frame_storage_consent=policy.get("store_camera_frames", False))
        result = self.post("exams/", data)
        self.assertEqual(result.status_code, 201, result.data)
        return ExamSession.objects.get(pk=result.data["id"])

    def event(self, exam, event_type="fullscreen_exit", **extra):
        result = self.post(f"exams/{exam.pk}/event/", {"event_id": str(uuid.uuid4()), "event_type": event_type, **extra})
        self.assertEqual(result.status_code, 200, result.data)
        return exam.events.filter(duplicate_of=None).latest("id")

    def review(self, event, decision="needs_attention", **extra):
        self.api.force_authenticate(self.teacher)
        return self.post(f"proctor-events/{event.pk}/review/", {"review_status": decision, "review_note": "Kontekst va mavjud dalil tekshirildi.", **extra})

    def camera(self, exam, face_count=0, event_id=None):
        result = {"face_count": face_count, "confidence": 0.91 if face_count else None, "face_confidences": [0.91] * face_count, "model_version": "isolated-test-model", "model_sha256": "test-digest", "detection_threshold": 0.8}
        with patch("intellect.proctor_camera.analyze_frame", return_value=(result, jpeg())):
            return self.api.post(f"/api/intellect/exams/{exam.pk}/camera-frame/", {"event_id": str(event_id or uuid.uuid4()), "frame": SimpleUploadedFile("camera.jpg", jpeg(), content_type="image/jpeg")}, format="multipart")

    def evidence(self, event):
        item = ProctorEvidence.objects.create(event=event, expires_at=timezone.now() + timedelta(hours=1))
        item.image.save("frame.jpg", ContentFile(jpeg()), save=True)
        return item

    def test_detail_context_source_and_chronology_are_real(self):
        exam = self.start()
        event = self.event(exam, occurred_at=(timezone.now() - timedelta(hours=2)).isoformat())
        self.event(exam, "visibility_hidden")
        self.api.force_authenticate(self.teacher)
        detail = self.api.get(f"/api/intellect/proctor-events/{event.pk}/")
        self.assertEqual(detail.status_code, 200, detail.data)
        data = detail.data
        self.assertEqual(data["user_name"], "Ali Valiyev")
        self.assertEqual(data["context"]["test_name"], self.section.title)
        self.assertEqual(data["context"]["group_name"], "101-guruh")
        self.assertEqual(data["context"]["course_name"], self.course.title)
        self.assertEqual(data["context"]["session_id"], str(exam.pk))
        self.assertEqual(data["event_label"], "To‘liq ekran rejimidan chiqildi")
        self.assertNotEqual(data["received_at"], data["occurred_at"])
        self.assertFalse(data["details"]["client_time_reliable"])
        self.assertFalse(data["evidence"]["image_available"])
        self.assertIsNone(data["model_result"])
        rows = self.api.get(data["timeline_url"]).data["results"]
        self.assertEqual([row["event_type"] for row in rows], ["fullscreen_exit", "visibility_hidden"])
        summary = self.api.get(f"/api/intellect/proctor-sessions/{exam.pk}/").data
        self.assertEqual(summary["counts"]["total"], 2)
        self.assertEqual(summary["session_status"], "active")
        self.assertTrue(summary["context_at_start"])

    def test_old_sessions_explicitly_use_current_context(self):
        exam = self.start()
        ExamSession.objects.filter(pk=exam.pk).update(context_snapshot={})
        event = self.event(exam)
        result = self.review(event)
        self.assertFalse(result.data["context"]["context_at_start"])

    def test_scope_blocks_students_leaders_and_foreign_teacher(self):
        exam = self.start()
        event = self.event(exam)
        camera_event = ProctoringEvent.objects.create(exam=exam, user=self.student, source="camera", event_type="camera_no_face")
        item = self.evidence(camera_event)
        paths = [f"proctor-events/{event.pk}/", f"proctor-sessions/{exam.pk}/", f"proctor-evidence/{item.pk}/"]
        for actor in (self.student, self.other, self.leader, self.foreign_teacher, None):
            self.api.force_authenticate(actor)
            for path in paths:
                result = self.api.get("/api/intellect/" + path)
                self.assertIn(result.status_code, (401, 403, 404), (actor, path, result.status_code))
            result = self.post(f"proctor-events/{event.pk}/review/", {"review_status": "confirmed", "review_note": "O‘zgartirishga ruxsat yo‘q"})
            self.assertIn(result.status_code, (401, 403, 404))
        self.assertEqual(ProctorReviewDecision.objects.count(), 0)

    def test_teacher_scope_requires_own_course_and_assigned_student(self):
        exam = self.start()
        event = self.event(exam)
        self.course.teacher.add(self.foreign_teacher)
        CourseAudience.objects.filter(pk=self.audience.pk).first().groups.clear()
        self.api.force_authenticate(self.foreign_teacher)
        self.assertEqual(self.api.get(f"/api/intellect/proctor-events/{event.pk}/").status_code, 404)

    def test_student_of_another_owned_course_does_not_grant_this_course_access(self):
        exam = self.start()
        event = self.event(exam)
        another = Course.objects.create(title="Boshqa kurs", category=self.course.category)
        another.teacher.add(self.teacher)
        CourseAudience.objects.create(course=another).groups.add(self.group)
        self.audience.groups.clear()
        self.api.force_authenticate(self.teacher)
        self.assertEqual(self.api.get(f"/api/intellect/proctor-events/{event.pk}/").status_code, 404)

    def test_browser_cannot_forge_model_or_image_evidence(self):
        exam = self.start()
        event = self.event(exam, source="camera", details={"face_count": 2}, screenshot="invented")
        self.evidence(event)
        result = self.review(event)
        self.assertEqual(result.data["source"], "browser")
        self.assertIsNone(result.data["model_result"])
        self.assertFalse(result.data["evidence"]["image_available"])
        item = event.evidence
        self.assertEqual(self.api.get(f"/api/intellect/proctor-evidence/{item.pk}/").status_code, 404)

    def test_exact_replay_and_near_duplicates_preserve_receipts(self):
        exam = self.start(strict=True, warning_limit=1)
        id1, id2 = str(uuid.uuid4()), str(uuid.uuid4())
        first = self.event(exam, event_id=id1)
        self.event(exam, event_id=id1)
        self.event(exam, event_id=id2)
        first.refresh_from_db()
        self.assertEqual(exam.events.count(), 1)
        self.assertEqual(first.occurrences, 2)
        self.assertEqual(ProctorEventReceipt.objects.count(), 2)
        hidden = self.event(exam, "visibility_hidden")
        self.assertEqual(hidden.details["incident_key"], first.details["incident_key"])
        self.assertFalse(hidden.details["counted_warning"])
        exam.refresh_from_db()
        self.assertEqual(exam.status, "active")
        self.assertFalse(exam.result)

    def test_uuid_from_other_session_rejected(self):
        exam = self.start()
        old = self.event(exam)
        self.post(f"exams/{exam.pk}/finish/")
        fresh = self.start()
        result = self.post(f"exams/{fresh.pk}/event/", {"event_id": str(old.event_id), "event_type": "window_blur"})
        self.assertEqual(result.status_code, 400)

    def test_uuid_cannot_be_reused_for_different_source_or_event_type(self):
        exam = self.start(mode="controlled", camera_enabled=True)
        event = self.event(exam)
        result = self.post(f"exams/{exam.pk}/event/", {"event_id": str(event.event_id), "event_type": "window_blur"})
        self.assertEqual(result.status_code, 400)
        self.assertEqual(self.camera(exam, event_id=event.event_id).status_code, 400)

    def test_review_requires_note_and_serializes_concurrent_decisions(self):
        exam = self.start()
        event = self.event(exam)
        self.assertEqual(self.review(event, review_note="Qisqa").status_code, 400)
        result = self.review(event, expected_version=0)
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data["review_version"], 1)
        self.assertEqual(self.review(event, expected_version=0).status_code, 409)
        self.assertEqual(ProctorReviewDecision.objects.count(), 1)
        history = ProctorReviewDecision.objects.get()
        self.assertEqual(history.reviewer, self.teacher)
        self.assertIsNotNone(history.created_at)
        self.assertTrue(AuditLog.objects.filter(action="proctor.decision").exists())

    def test_review_request_is_idempotent(self):
        exam = self.start()
        event = self.event(exam)
        request_id = str(uuid.uuid4())
        for _ in range(2):
            self.assertEqual(self.review(event, request_id=request_id, expected_version=0).status_code, 200)
        self.assertEqual(ProctorReviewDecision.objects.count(), 1)
        self.assertEqual(self.review(event, "not_confirmed", request_id=request_id).status_code, 400)

    def test_strict_confirmation_requires_acknowledgement_then_zero_and_restores(self):
        exam = self.start(strict=True, warning_limit=1)
        qid = str(exam.question_ids[0])
        self.api.patch(f"/api/intellect/exams/{exam.pk}/answers/", {"answers": {qid: "1"}}, format="json")
        event = self.event(exam)
        self.assertEqual(self.review(event, "confirmed").status_code, 400)
        self.assertEqual(self.review(event, "confirmed", apply_strict_policy=True).status_code, 200)
        exam.refresh_from_db()
        self.assertEqual(exam.status, "terminated")
        self.assertEqual(exam.result["percent"], 0)
        self.assertEqual(exam.result["raw_percent"], 50)
        self.assertEqual(exam.answers, {qid: "1"})
        result = QuizResult.objects.get(pk=exam.result["id"])
        self.assertEqual(result.percent, 0)
        self.assertEqual(result.correct_answers, 1)
        self.assertEqual(self.review(event, "not_confirmed").status_code, 200)
        result.refresh_from_db(); exam.refresh_from_db()
        self.assertEqual(result.percent, 50)
        self.assertEqual(exam.result["percent"], 50)
        self.assertEqual(ProctorReviewDecision.objects.count(), 2)
        self.assertEqual(QuizResult.objects.count(), 1)

    def test_zero_remains_until_all_confirmed_incidents_reversed(self):
        exam = self.start(strict=True)
        event = self.event(exam)
        another = self.event(exam, "visibility_hidden")
        self.review(event, "confirmed", apply_strict_policy=True)
        self.review(another, "confirmed", apply_strict_policy=True)
        self.review(event, "not_confirmed")
        exam.refresh_from_db()
        self.assertEqual(exam.policy_action["type"], "zero_confirmed_violation")
        self.review(another, "not_confirmed")
        exam.refresh_from_db()
        self.assertEqual(exam.policy_action["type"], "decision_reversed")

    def test_non_strict_human_decision_does_not_terminate(self):
        exam = self.start()
        event = self.event(exam)
        self.assertEqual(self.review(event, "confirmed").status_code, 200)
        exam.refresh_from_db()
        self.assertEqual(exam.status, "active")
        self.assertFalse(exam.policy_action)

    def test_simulation_cannot_impose_real_zero(self):
        exam = self.start(strict=True)
        event = ProctoringEvent.objects.create(exam=exam, user=self.student, source="simulation", event_type="fullscreen_exit")
        self.assertEqual(self.review(event, "confirmed").status_code, 200)
        exam.refresh_from_db()
        self.assertEqual(exam.status, "active")
        self.assertFalse(QuizResult.objects.exists())

    def test_informational_camera_check_cannot_be_confirmed(self):
        exam = self.start()
        event = ProctoringEvent.objects.create(exam=exam, user=self.student, source="camera", event_type="camera_check")
        self.assertEqual(self.review(event, "confirmed").status_code, 400)

    def test_legacy_confirmed_flag_alone_cannot_impose_new_zero(self):
        exam = self.start(strict=True)
        ProctoringEvent.objects.create(exam=exam, user=self.student, source="browser", event_type="window_blur", review_status="confirmed")
        event = self.event(exam)
        self.assertEqual(self.review(event, "needs_attention").status_code, 200)
        exam.refresh_from_db()
        self.assertEqual(exam.status, "active")
        self.assertFalse(exam.policy_action)

    def test_completed_result_can_be_reviewed_without_creating_attempt(self):
        exam = self.start(strict=True)
        self.api.patch(f"/api/intellect/exams/{exam.pk}/answers/", {"answers": {str(qid): "1" for qid in exam.question_ids}}, format="json")
        event = self.event(exam)
        self.post(f"exams/{exam.pk}/finish/")
        self.review(event, "confirmed", apply_strict_policy=True)
        exam.refresh_from_db()
        self.assertEqual(exam.status, "submitted")
        self.assertEqual(exam.result["raw_percent"], 100)
        self.assertEqual(exam.result["percent"], 0)
        self.assertEqual(QuizResult.objects.count(), 1)
        self.review(event, "not_confirmed")
        self.assertTrue(QuizResult.objects.get().is_passed)

    def test_preflight_authentication_and_camera_off_by_default(self):
        result = self.post("exams/preflight/", {"source": "section", "source_id": self.quiz.pk})
        self.assertEqual(result.status_code, 200, result.data)
        self.assertTrue(result.data["authenticated"])
        self.assertEqual(result.data["policy"]["mode"], "ordinary")
        self.assertFalse(result.data["policy"]["camera_enabled"])
        self.assertTrue(result.data["camera_model"]["not_required"])
        self.api.force_authenticate(None)
        self.assertEqual(self.post("exams/preflight/", {"source": "section", "source_id": self.quiz.pk}).status_code, 401)

    def test_camera_ordinary_and_missing_consent_are_rejected(self):
        exam = self.start()
        self.assertEqual(self.camera(exam).status_code, 403)
        self.post(f"exams/{exam.pk}/finish/")
        self.audience.security_policy = {"mode": "controlled", "camera_enabled": True}
        self.audience.save()
        result = self.post("exams/", {"source": "section", "source_id": self.quiz.pk, "consent": True})
        self.assertEqual(result.status_code, 400)
        self.assertFalse(ExamCameraConsent.objects.exists())

    def test_camera_storage_consent_and_permission_required(self):
        self.audience.security_policy = {"mode": "controlled", "camera_enabled": True, "store_camera_frames": True}
        self.audience.save()
        data = {"source": "section", "source_id": self.quiz.pk, "consent": True, "camera_consent": True}
        self.assertEqual(self.post("exams/", data).status_code, 400)
        data["camera_permission_granted"] = True
        self.assertEqual(self.post("exams/", data).status_code, 400)

    def test_missing_local_model_blocks_controlled_start_only(self):
        with patch("intellect.proctor_camera.camera_model_status", return_value={"available": False}):
            ordinary = self.start()
            self.post(f"exams/{ordinary.pk}/finish/")
            self.audience.security_policy = {"mode": "controlled", "camera_enabled": True}
            self.audience.save()
            result = self.post("exams/", {"source": "section", "source_id": self.quiz.pk, "consent": True, "camera_consent": True, "camera_permission_granted": True})
            self.assertEqual(result.status_code, 503)
            self.assertEqual(ExamSession.objects.count(), 1)

    def test_policy_rejects_invalid_modes_limits_and_types(self):
        self.api.force_authenticate(self.admin)
        for policy in ({"camera_enabled": True}, {"store_camera_frames": True}, {"evidence_retention_hours": 169}, {"strict": "true"}, {"mode": "unknown"}, {"invented": True}):
            result = self.api.patch(f"/api/intellect/audiences/{self.audience.pk}/", {"security_policy": policy}, format="json")
            self.assertEqual(result.status_code, 400, policy)

    def test_camera_ai_signal_never_automatically_imposes_zero(self):
        exam = self.start(mode="controlled", camera_enabled=True, strict=True)
        result = self.camera(exam, face_count=2)
        self.assertEqual(result.status_code, 200, result.data)
        self.assertFalse(result.data["automatic_penalty"])
        self.assertEqual(exam.events.get().source, "camera")
        self.assertEqual(exam.events.get().review_status, "pending")
        self.assertFalse(ProctorEvidence.objects.exists())
        exam.refresh_from_db()
        self.assertEqual(exam.status, "active")
        self.assertFalse(QuizResult.objects.exists())

    def test_camera_replay_is_exact_and_metadata_is_retained(self):
        exam = self.start(mode="controlled", camera_enabled=True)
        event_id = uuid.uuid4()
        for _ in range(2):
            self.assertEqual(self.camera(exam, face_count=1, event_id=event_id).status_code, 200)
        self.assertEqual(exam.events.count(), 1)
        self.assertEqual(exam.camera_consent.checks_count, 1)
        self.assertEqual(exam.events.get().details["model_version"], "isolated-test-model")

    def test_normal_camera_check_never_stores_frame_even_when_storage_enabled(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        result = self.camera(exam, face_count=1)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(exam.events.get().event_type, "camera_check")
        self.assertFalse(ProctorEvidence.objects.exists())

    def test_session_policy_is_frozen_at_start(self):
        exam = self.start()
        self.audience.security_policy = {"mode": "controlled", "camera_enabled": True, "strict": True}
        self.audience.save()
        result = self.api.get(f"/api/intellect/exams/{exam.pk}/")
        self.assertEqual(result.data["mode"], "ordinary")
        self.assertFalse(result.data["camera"]["enabled"])
        self.assertFalse(result.data["policy"]["strict"])

    def test_protected_frame_scope_headers_and_no_public_url(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        result = self.camera(exam)
        self.assertTrue(result.data["saved_frame"])
        item = ProctorEvidence.objects.get()
        self.assertNotIn("/media/", item.image.url)
        for actor in (self.teacher, self.admin):
            self.api.force_authenticate(actor)
            response = self.api.get(item.image.url)
            try:
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Cache-Control"], "private, no-store")
                self.assertEqual(response["X-Content-Type-Options"], "nosniff")
                self.assertEqual(b"".join(response.streaming_content), jpeg())
            finally: response.close()
        self.assertEqual(AuditLog.objects.filter(action="proctor.evidence_viewed").count(), 2)

    def test_expired_frame_is_deleted_on_access_but_metadata_stays(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        self.camera(exam)
        item = ProctorEvidence.objects.get()
        filename = item.image.path
        item.expires_at = timezone.now() - timedelta(seconds=1); item.save()
        self.api.force_authenticate(self.teacher)
        self.assertEqual(self.api.get(item.image.url).status_code, 410)
        self.assertFalse(Path(filename).exists())
        item.refresh_from_db()
        self.assertEqual(item.purge_reason, "retention_expired")
        self.assertEqual(exam.events.count(), 1)

    def test_revoke_deletes_frames_and_stops_new_checks(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        self.camera(exam)
        item = ProctorEvidence.objects.get(); filename = item.image.path
        result = self.post(f"exams/{exam.pk}/camera-revoke/")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertFalse(result.data["camera"]["consent_active"])
        self.assertFalse(Path(filename).exists())
        self.assertEqual(self.camera(exam).status_code, 403)
        item.refresh_from_db()
        self.assertEqual(item.purge_reason, "consent_revoked")
        self.assertTrue(exam.events.filter(event_type="camera_consent_revoked", source="server").exists())

    def test_camera_frame_requires_owner_active_session_and_size_limit(self):
        exam = self.start(mode="controlled", camera_enabled=True)
        self.api.force_authenticate(self.other)
        self.assertEqual(self.camera(exam).status_code, 404)
        self.api.force_authenticate(self.student)
        result = self.api.post(f"/api/intellect/exams/{exam.pk}/camera-frame/", {"event_id": str(uuid.uuid4()), "frame": SimpleUploadedFile("large.jpg", b"x" * (1200 * 1024))}, format="multipart")
        self.assertEqual(result.status_code, 400)
        self.post(f"exams/{exam.pk}/finish/")
        self.assertEqual(self.camera(exam).status_code, 400)

    def test_camera_rate_limit_does_not_block_answer_saving(self):
        exam = self.start(mode="controlled", camera_enabled=True)
        for _ in range(6): self.assertEqual(self.camera(exam, 1).status_code, 200)
        self.assertEqual(self.camera(exam, 1).status_code, 429)
        result = self.api.patch(f"/api/intellect/exams/{exam.pk}/answers/", {"answers": {}}, format="json")
        self.assertEqual(result.status_code, 200)

    def test_retention_worker_and_dry_run_keep_event_history(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        self.camera(exam)
        item = ProctorEvidence.objects.get(); filename = item.image.path
        ProctorEvidence.objects.filter(pk=item.pk).update(expires_at=timezone.now() - timedelta(seconds=1))
        call_command("purge_proctor_evidence", dry_run=True, stdout=io.StringIO())
        self.assertTrue(Path(filename).exists())
        call_command("proctor_retention_worker", once=True, stdout=io.StringIO())
        self.assertFalse(Path(filename).exists())
        self.assertEqual(ProctoringEvent.objects.count(), 1)

    def test_legacy_deduplication_keeps_all_original_rows(self):
        exam = self.start()
        first = self.event(exam)
        second = ProctoringEvent.objects.create(exam=exam, user=self.student, source="browser", event_type=first.event_type)
        call_command("deduplicate_proctor_events", stdout=io.StringIO())
        self.assertEqual(ProctoringEvent.objects.filter(duplicate_of=None).count(), 2)
        call_command("deduplicate_proctor_events", apply=True, stdout=io.StringIO())
        second.refresh_from_db(); first.refresh_from_db()
        self.assertEqual(second.duplicate_of, first)
        self.assertEqual(first.occurrences, 2)
        self.assertEqual(ProctoringEvent.objects.count(), 2)

    def test_cascade_delete_also_removes_private_file_after_commit(self):
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        self.camera(exam)
        item = ProctorEvidence.objects.get(); filename = item.image.path
        with self.captureOnCommitCallbacks(execute=True):
            exam.delete()
        self.assertFalse(Path(filename).exists())

    def test_interrupted_write_orphan_is_purged_without_touching_current_frame(self):
        from intellect.proctor_camera import purge_orphaned_frames
        exam = self.start(mode="controlled", camera_enabled=True, store_camera_frames=True)
        self.camera(exam)
        item = ProctorEvidence.objects.get()
        root = Path(item.image.storage.location)
        orphan = root / str(exam.pk) / f"{uuid.uuid4()}.jpg"
        orphan.write_bytes(jpeg())
        stamp = (timezone.now() - timedelta(minutes=6)).timestamp()
        os.utime(orphan, (stamp, stamp))
        self.assertEqual(purge_orphaned_frames(), 1)
        self.assertFalse(orphan.exists())
        self.assertTrue(Path(item.image.path).exists())

    def test_audit_is_json_admin_only_and_redacts_sensitive_fields(self):
        AuditLog.objects.create(actor=self.teacher, action="test", metadata={"password": "hidden", "nested": {"token": "hidden", "decision": "confirmed"}})
        self.api.force_authenticate(self.teacher)
        self.assertEqual(self.api.get("/api/intellect/audit/").status_code, 403)
        self.api.force_authenticate(self.admin)
        result = self.api.get("/api/intellect/audit/")
        self.assertEqual(result.status_code, 200, result.data)
        data = result.data["results"][0]
        self.assertEqual(data["actor_name"], self.teacher.username)
        self.assertNotIn("password", data["metadata"])
        self.assertEqual(data["metadata"]["nested"], {"decision": "confirmed"})

    def test_legacy_submission_guard_preserves_ordinary_and_blocks_strict(self):
        guard_legacy_submission(self.student, self.quiz, "section")
        self.audience.security_policy = {"strict": True}; self.audience.save()
        from rest_framework.exceptions import ValidationError
        with self.assertRaises(ValidationError): guard_legacy_submission(self.student, self.quiz, "section")

class RealLocalCameraModelTests(SimpleTestCase):
    def test_actual_local_model_single_multiple_and_no_face(self):
        fixture = ROOT / "tests" / "fixtures" / "opencv-face-sample.jpg"
        if not fixture.exists():
            self.skipTest("Face portrait fixtures are excluded from the reviewer distribution.")
        sample = Image.open(fixture).convert("RGB")
        for count in (0, 1, 2):
            if count == 0:
                image = Image.new("RGB", (640, 480), "white")
            elif count == 1:
                image = sample.copy()
            else:
                face = sample.resize((320, 320))
                image = Image.new("RGB", (640, 320)); image.paste(face, (0, 0)); image.paste(face, (320, 0))
            upload = io.BytesIO(); image.save(upload, "JPEG")
            result, stored = analyze_frame(SimpleUploadedFile("frame.jpg", upload.getvalue()))
            self.assertEqual(result["face_count"], count, result)
            self.assertIn("yunet", result["model_version"])
            self.assertEqual(len(result["model_sha256"]), 64)
            if count:
                self.assertGreaterEqual(result["confidence"], 0.8)
            else:
                self.assertIsNone(result["confidence"])
            decoded = Image.open(io.BytesIO(stored))
            self.assertEqual(result["frame_sha256"], hashlib.sha256(stored).hexdigest())
            self.assertEqual(decoded.format, "JPEG")
            self.assertFalse(decoded.getexif())

    def test_invalid_and_oversized_frames_are_rejected(self):
        from rest_framework.exceptions import ValidationError
        for content in (b"not a frame", b"x" * (1024 * 1024 + 1), jpeg(size=(2000, 2000))):
            with self.assertRaises(ValidationError): analyze_frame(SimpleUploadedFile("frame.jpg", content))

    def test_unusable_model_is_reported_before_start(self):
        from intellect.proctor_camera import camera_model_status
        with tempfile.TemporaryDirectory() as folder:
            model = Path(folder) / "invalid.onnx"
            model.write_bytes(b"not an ONNX model")
            with override_settings(FACE_VERIFICATION_DETECTION_MODEL_PATH=str(model)):
                self.assertFalse(camera_model_status()["available"])
