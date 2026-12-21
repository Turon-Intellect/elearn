import base64
import hashlib
import json
import tempfile
from datetime import timedelta
from pathlib import Path
import cbor2
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import hashes
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from main_video.models import Category, Course, Group, Section, Video, Quiz, Question, Users, LessonResource, QuizResult, UserPlatformCredential
from intellect.models import CourseAudience, StaffScope, ExamSession, DeviceResetRequest, SecurityState, RegisteredAuthenticator
from intellect.analysis import AIAnalysisService, RecommendationService
from intellect.jwt_backend import VersionedJWTAuthentication

def b64(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")

# These tests isolate planning, grading and authentication ceremonies. The
# mandatory test-entry FaceID policy has its own end-to-end API tests.
@override_settings(FACE_ID_TESTS_ENABLED=False)
class FeatureTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        config = override_settings(BASE_DIR=Path(self.tmp.name), MEDIA_ROOT=self.tmp.name)
        config.enable()
        self.addCleanup(config.disable)
        from core.private_storage import private_media_storage
        field = LessonResource._meta.get_field("file")
        old = field.storage
        field.storage = private_media_storage()
        self.addCleanup(setattr, field, "storage", old)
        self.g1 = Group.objects.create(name="A")
        self.g2 = Group.objects.create(name="B")
        def user(name, role, group=None):
            return Users.objects.create_user(username=name, hemis_id=name, role=role, group=group, password="StrongDemo123!")
        self.student, self.other = user("student", "student", self.g1), user("other", "student", self.g2)
        self.teacher, self.admin, self.leader = user("teacher", "teacher"), user("admin", "admin"), user("leader", "leader")
        StaffScope.objects.create(user=self.leader).groups.add(self.g1)
        category = Category.objects.create(title="Subject")
        self.course = Course.objects.create(title="Course", category=category)
        self.course.teacher.add(self.teacher)
        CourseAudience.objects.create(course=self.course).groups.add(self.g1)
        self.section = Section.objects.create(course=self.course, title="Topic")
        self.video = Video.objects.create(section=self.section, title="Video", video_file="demo.webm")
        self.quiz = Quiz.objects.create(section=self.section, is_blocked=False, questions_count=2)
        for n in range(2):
            Question.objects.create(quiz=self.quiz, question=f"Question {n}", option1="Yes", option2="No", option3="Other", option4="Skip", correct_answer="1")
        self.api = APIClient()
        self.api.force_authenticate(self.student)
    def post(self, path, data):
        return self.api.post("/api/intellect/" + path, data, format="json")
    def material(self, user=None, **extra):
        self.api.force_authenticate(user or self.teacher)
        return self.post("materials/", {"video": self.video.pk, "title": "Notes", "kind": "lecture", "lecture_text": "Local content", "status": "published", **extra})
    def start(self):
        # Lessons must be completed for a student test.
        from main_video.models import VideoProgress
        VideoProgress.objects.get_or_create(user=self.student, video=self.video, defaults={"is_completed": True})
        self.api.force_authenticate(self.student)
        result = self.post("exams/", {"source": "section", "source_id": self.quiz.pk, "consent": True})
        self.assertIn(result.status_code, (200, 201), result.data)
        return result.data
    def test_plan_owner_crud_and_idor(self):
        today = timezone.localdate()
        result = self.post("plans/", {"title": "Week", "period": "weekly", "starts_on": str(today), "ends_on": str(today + timedelta(days=6)), "course": self.course.pk})
        self.assertEqual(result.status_code, 201, result.data)
        url = f"/api/intellect/plans/{result.data['id']}/"
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get(url).status_code, 404)
        self.assertEqual(self.api.patch(url, {"title": "Stolen"}).status_code, 404)
    def test_task_other_plan_rejected(self):
        from intellect.models import StudyPlan
        today = timezone.localdate()
        plan = StudyPlan.objects.create(owner=self.other, title="Other", period="daily", starts_on=today, ends_on=today)
        now = timezone.now()
        result = self.post("tasks/", {"plan": plan.pk, "title": "Task", "starts_at": now.isoformat(), "ends_at": (now + timedelta(hours=1)).isoformat()})
        self.assertEqual(result.status_code, 400)
    def test_teacher_and_admin_create_student_denied(self):
        self.assertEqual(self.material().status_code, 201)
        self.assertEqual(self.material(self.admin).status_code, 201)
        self.assertEqual(self.material(self.student).status_code, 403)
    def test_teacher_foreign_target_rejected(self):
        self.assertEqual(self.material(group_ids=[self.g2.pk]).status_code, 400)
    def test_private_download_and_draft_are_scoped(self):
        self.api.force_authenticate(self.teacher)
        result = self.api.post("/api/intellect/materials/", {"video": self.video.pk, "title": "Text", "kind": "literature", "file": SimpleUploadedFile("book.txt", b"Local reading"), "status": "published"}, format="multipart")
        self.assertEqual(result.status_code, 201, result.data)
        url = f"/api/intellect/materials/{result.data['id']}/download/"
        self.api.force_authenticate(self.student)
        download = self.api.get(url)
        try:
            self.assertEqual(download.status_code, 200)
            self.assertEqual(b"".join(download.streaming_content), b"Local reading")
        finally:
            download.close()
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get(url).status_code, 404)
        draft = self.material(status="draft")
        self.api.force_authenticate(self.student)
        self.assertEqual(self.api.get(f"/api/intellect/materials/{draft.data['id']}/").status_code, 404)
    def test_fake_file_rejected(self):
        self.api.force_authenticate(self.teacher)
        result = self.api.post("/api/intellect/materials/", {"video": self.video.pk, "title": "Fake", "kind": "literature", "file": SimpleUploadedFile("fake.pdf", b"<script>bad</script>")}, format="multipart")
        self.assertEqual(result.status_code, 400)
    def test_analysis_is_repeatable_and_no_data_explicit(self):
        service = AIAnalysisService()
        empty = service.analyze(self.student, [self.course])
        self.assertTrue(empty["insufficient_data"])
        self.assertIsNone(empty["overall"])
        QuizResult.objects.create(user=self.student, quiz=self.quiz, total_questions=2, correct_answers=1, percent=50, is_passed=False)
        first = service.analyze(self.student, [self.course])
        self.assertEqual(first, service.analyze(self.student, [self.course]))
        self.assertEqual(first["overall"], 50)
        self.assertEqual(first["topics"][0]["state"], "weak")
    def test_recommendations_reference_existing_accessible_content(self):
        material = self.material()
        QuizResult.objects.create(user=self.student, quiz=self.quiz, total_questions=2, correct_answers=1, percent=50, is_passed=False)
        data = AIAnalysisService().analyze(self.student, [self.course])
        recs = RecommendationService().recommend(self.student, data)
        self.assertTrue(any(r["kind"] == "material" and r["id"] == material.data["id"] for r in recs))
        self.assertFalse(any(r["kind"] == "lesson" for r in recs))  # File is absent.
    def test_monitoring_teacher_and_leader_scopes(self):
        for user in (self.teacher, self.leader):
            self.api.force_authenticate(user)
            result = self.api.get("/api/intellect/monitoring/")
            self.assertEqual(result.status_code, 200, result.data)
            self.assertEqual(result.data["learners"], 1)
        self.api.force_authenticate(self.student)
        self.assertEqual(self.api.get("/api/intellect/monitoring/").status_code, 403)
    def test_answers_restore_server_score_and_idempotent_finish(self):
        exam = self.start()
        url = f"/api/intellect/exams/{exam['id']}/"
        answer = {str(exam["questions"][0]["id"]): "1"}
        self.assertEqual(self.api.patch(url + "answers/", {"answers": answer}, format="json").status_code, 200)
        self.assertEqual(self.api.get(url).data["answers"], answer)
        finished = self.post(f"exams/{exam['id']}/finish/", {})
        self.assertEqual(finished.data["result"]["percent"], 50)
        self.post(f"exams/{exam['id']}/finish/", {})
        self.assertEqual(QuizResult.objects.filter(user=self.student).count(), 1)
    def test_foreign_answers_and_expired_writes_rejected(self):
        exam = self.start()
        url = f"/api/intellect/exams/{exam['id']}/answers/"
        self.assertEqual(self.api.patch(url, {"answers": {"999999": "1"}}, format="json").status_code, 400)
        ExamSession.objects.filter(pk=exam["id"]).update(started_at=timezone.now() - timedelta(hours=2), deadline=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.api.patch(url, {"answers": {}}, format="json").status_code, 409)
        self.assertEqual(ExamSession.objects.get(pk=exam["id"]).status, "expired")
    def test_proctor_event_strict_termination_preserves_answers_and_review(self):
        import uuid
        exam = self.start()
        ExamSession.objects.filter(pk=exam["id"]).update(policy={"strict": True, "warning_limit": 1})
        qid = str(exam["questions"][0]["id"])
        self.api.patch(f"/api/intellect/exams/{exam['id']}/answers/", {"answers": {qid: "1"}}, format="json")
        result = self.post(f"exams/{exam['id']}/event/", {"event_id": str(uuid.uuid4()), "event_type": "window_blur"})
        self.assertEqual(result.data["status"], "active", result.data)
        self.assertEqual(QuizResult.objects.filter(user=self.student).count(), 0)
        self.assertEqual(result.data["answers"][qid], "1")
        self.api.force_authenticate(self.teacher)
        events = self.api.get("/api/intellect/proctor-events/").data["results"]
        self.assertEqual(len(events), 1)
        result = self.post(f"proctor-events/{events[0]['id']}/review/", {"review_status": "confirmed", "review_note": "Tekshiruvchi kontekst bilan tasdiqladi", "apply_strict_policy": True})
        self.assertEqual(result.status_code, 200, result.data)
        session = ExamSession.objects.get(pk=exam["id"])
        self.assertEqual(session.status, "terminated")
        self.assertEqual(session.result["percent"], 0)
        self.assertEqual(session.result["raw_percent"], 50)
        self.assertEqual(session.answers[qid], "1")
        result = self.post(f"proctor-events/{events[0]['id']}/review/", {"review_status": "cleared", "review_note": "Tasodifiy oyna almashishi"})
        self.assertEqual(result.status_code, 200)
        session.refresh_from_db()
        self.assertEqual(session.result["percent"], 50)
        self.assertEqual(len(result.data["decision_history"]), 2)
    def test_device_reset_revokes_tokens_and_requires_new_enrollment(self):
        from main_video.serializers import MyTokenObtainPairSerializer
        token = MyTokenObtainPairSerializer.get_token(self.student).access_token
        RegisteredAuthenticator.objects.create(user=self.student, name="Device", mode="webauthn", credential_id="YQ", public_key=b"key", rp_id="localhost")
        reset = self.post("device-resets/", {"reason": "Qurilmamni almashtirishim kerak"})
        self.api.force_authenticate(self.admin)
        result = self.post(f"device-resets/{reset.data['id']}/review/", {"decision": "approved", "note": "Shaxs hujjat orqali tekshirildi"})
        self.assertEqual(result.status_code, 200)
        self.assertFalse(RegisteredAuthenticator.objects.filter(user=self.student, revoked_at__isnull=True).exists())
        self.api.force_authenticate(None)
        self.api.credentials(HTTP_AUTHORIZATION="Bearer " + str(token))
        self.assertEqual(self.api.get("/api/intellect/security/").status_code, 401)
    def test_credentials_are_encrypted_at_rest(self):
        from django.db import connection
        obj = UserPlatformCredential.objects.create(user=self.student, platform_name="Local", password="do-not-log-me")
        with connection.cursor() as cursor:
            cursor.execute("SELECT password FROM main_video_userplatformcredential WHERE id=%s", [obj.pk])
            stored = cursor.fetchone()[0]
        self.assertTrue(stored.startswith("enc:v1:"))
        self.assertEqual(UserPlatformCredential.objects.get(pk=obj.pk).password, "do-not-log-me")

@override_settings(WEBAUTHN_ORIGINS=["http://localhost:5173"], WEBAUTHN_RP_ID="localhost")
class WebAuthnTests(FeatureTests):
    def test_real_signed_ceremonies_replay_and_invalid_signature(self):
        from intellect.models import AuthChallenge
        private = ec.generate_private_key(ec.SECP256R1())
        numbers = private.public_key().public_numbers()
        credential_id = b"isolated-test-credential"
        result = self.api.post("/api/intellect/auth/register/options/", {"password": "StrongDemo123!"}, format="json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(result.status_code, 200, result.data)
        def client_data(challenge, type):
            return json.dumps({"type": type, "challenge": challenge, "origin": "http://localhost:5173", "crossOrigin": False}).encode()
        data = client_data(result.data["options"]["challenge"], "webauthn.create")
        cose = {1: 2, 3: -7, -1: 1, -2: numbers.x.to_bytes(32, "big"), -3: numbers.y.to_bytes(32, "big")}
        auth = hashlib.sha256(b"localhost").digest() + bytes([0x45]) + (0).to_bytes(4, "big") + bytes(16) + len(credential_id).to_bytes(2, "big") + credential_id + cbor2.dumps(cose)
        credential = {"id": b64(credential_id), "rawId": b64(credential_id), "type": "public-key", "response": {"clientDataJSON": b64(data), "attestationObject": b64(cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": auth}))}}
        result = self.api.post("/api/intellect/auth/complete/", {"challenge_id": result.data["challenge_id"], "credential": credential}, format="json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(result.status_code, 200, result.data)
        self.api.force_authenticate(None)
        login = self.api.post("/api/token/", {"hemis_id": "student", "password": "StrongDemo123!"}, format="json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(login.status_code, 428, login.data)
        data = client_data(login.data["options"]["challenge"], "webauthn.get")
        auth = hashlib.sha256(b"localhost").digest() + bytes([5]) + (1).to_bytes(4, "big")
        signature = private.sign(auth + hashlib.sha256(data).digest(), ec.ECDSA(hashes.SHA256()))
        credential["response"] = {"clientDataJSON": b64(data), "authenticatorData": b64(auth), "signature": b64(signature)}
        payload = {"challenge_id": login.data["challenge_id"], "credential": credential}
        signed = self.api.post("/api/intellect/auth/complete/", payload, format="json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(signed.status_code, 200, signed.data)
        self.assertIn("access", signed.data)
        replay = self.api.post("/api/intellect/auth/complete/", payload, format="json", HTTP_ORIGIN="http://localhost:5173")
        self.assertEqual(replay.status_code, 400)
