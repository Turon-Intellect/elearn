import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from core.proctor_storage import proctor_evidence_storage, evidence_upload_to


class CourseAudience(models.Model):
    course = models.OneToOneField("main_video.Course", on_delete=models.CASCADE, related_name="audience")
    groups = models.ManyToManyField("main_video.Group", blank=True, related_name="assigned_courses")
    students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="assigned_courses")
    security_policy = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return str(self.course)


class StaffScope(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="staff_scope")
    groups = models.ManyToManyField("main_video.Group", blank=True, related_name="scoped_staff")

    def __str__(self):
        return str(self.user)


class StudyPlan(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="study_plans")
    title = models.CharField(max_length=160)
    period = models.CharField(max_length=10, choices=[("daily", "Kunlik"), ("weekly", "Haftalik")])
    starts_on = models.DateField()
    ends_on = models.DateField()
    course = models.ForeignKey("main_video.Course", null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-starts_on", "-id")
        constraints = [models.CheckConstraint(condition=Q(ends_on__gte=models.F("starts_on")), name="plan_date_order")]
        indexes = [models.Index(fields=["owner", "starts_on"])]


class StudyTask(models.Model):
    plan = models.ForeignKey(StudyPlan, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    priority = models.CharField(max_length=10, choices=[("low", "Past"), ("normal", "Odatiy"), ("high", "Muhim")], default="normal")
    course = models.ForeignKey("main_video.Course", null=True, blank=True, on_delete=models.SET_NULL)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("ends_at", "id")
        constraints = [models.CheckConstraint(condition=Q(ends_at__gt=models.F("starts_at")), name="task_time_order")]
        indexes = [models.Index(fields=["plan", "ends_at", "completed_at"])]


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    kind = models.CharField(max_length=30, default="info")
    url = models.CharField(max_length=400, blank=True)
    dedup_key = models.CharField(max_length=200, unique=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-id")
        indexes = [models.Index(fields=["user", "read_at", "created_at"])]


class MaterialPublication(models.Model):
    resource = models.OneToOneField("main_video.LessonResource", on_delete=models.CASCADE, related_name="publication")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=[("draft", "Qoralama"), ("published", "Nashr qilingan")], default="draft")
    groups = models.ManyToManyField("main_video.Group", blank=True)
    students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="targeted_materials")
    published_at = models.DateTimeField(null=True, blank=True)


class AssignmentPolicy(models.Model):
    assignment = models.OneToOneField("main_video.Missiya", on_delete=models.CASCADE, related_name="policy")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    due_at = models.DateTimeField(null=True, blank=True)
    groups = models.ManyToManyField("main_video.Group", blank=True)
    students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="targeted_assignments")


class LegalCase(models.Model):
    title = models.CharField(max_length=200)
    description = models.TextField()
    questions = models.JSONField(default=list)
    course = models.ForeignKey("main_video.Course", on_delete=models.CASCADE, related_name="legal_cases")
    section = models.ForeignKey("main_video.Section", null=True, blank=True, on_delete=models.SET_NULL)
    difficulty = models.CharField(max_length=12, choices=[("easy", "Boshlang‘ich"), ("medium", "O‘rta"), ("hard", "Murakkab")], default="medium")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    groups = models.ManyToManyField("main_video.Group", blank=True)
    students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="targeted_cases")
    is_published = models.BooleanField(default=False)
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-id")


class CaseSubmission(models.Model):
    case = models.ForeignKey(LegalCase, on_delete=models.CASCADE, related_name="submissions")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="case_submissions")
    answer = models.TextField()
    grade = models.PositiveSmallIntegerField(null=True, blank=True)
    feedback = models.TextField(blank=True)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_case_submissions")
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-submitted_at", "-id")
        constraints = [
            models.UniqueConstraint(fields=["case", "student"], name="one_case_submission_per_student"),
            models.CheckConstraint(condition=Q(grade__isnull=True) | Q(grade__lte=100), name="case_grade_range"),
        ]


class SecurityState(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="security_state")
    session_version = models.PositiveIntegerField(default=0)
    device_required = models.BooleanField(default=False)


class RegisteredAuthenticator(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="authenticators")
    name = models.CharField(max_length=100)
    mode = models.CharField(max_length=12, choices=[("webauthn", "WebAuthn"), ("demo", "Demo browser key")])
    credential_id = models.CharField(max_length=1400, unique=True)
    public_key = models.BinaryField()
    rp_id = models.CharField(max_length=255)
    sign_count = models.PositiveBigIntegerField(default=0)
    backup_eligible = models.BooleanField(default=False)
    backed_up = models.BooleanField(default=False)
    transports = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user"], condition=Q(revoked_at__isnull=True), name="one_active_authenticator_per_user")]


class AuthChallenge(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    purpose = models.CharField(max_length=30)
    mode = models.CharField(max_length=12)
    challenge = models.BinaryField()
    origin = models.CharField(max_length=300)
    rp_id = models.CharField(max_length=255)
    expires_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    context = models.JSONField(default=dict)


class DeviceResetRequest(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="device_reset_requests")
    reason = models.TextField()
    status = models.CharField(max_length=12, choices=[("pending", "Kutilmoqda"), ("approved", "Tasdiqlandi"), ("denied", "Rad etildi")], default="pending")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_device_resets")
    review_note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at", "-id")
        constraints = [models.UniqueConstraint(fields=["user"], condition=Q(status="pending"), name="one_pending_device_reset")]


class BiometricConsent(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="biometric_consent")
    granted_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    policy_version = models.CharField(max_length=20, default="camera-1")
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="recorded_biometric_consents")


class ExamSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="exam_sessions")
    source = models.CharField(max_length=12, choices=[("section", "Kurs testi"), ("category", "Umumiy test"), ("live", "Jonli test")])
    source_id = models.PositiveBigIntegerField()
    course = models.ForeignKey("main_video.Course", null=True, blank=True, on_delete=models.SET_NULL)
    legacy_session_id = models.PositiveBigIntegerField(null=True, blank=True)
    question_ids = models.JSONField(default=list)
    answers = models.JSONField(default=dict)
    option_order = models.JSONField(default=dict)
    policy = models.JSONField(default=dict)
    mode = models.CharField(max_length=12, choices=[("ordinary", "Oddiy"), ("controlled", "Nazoratli")], default="ordinary")
    context_snapshot = models.JSONField(default=dict, blank=True)
    policy_action = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=12, choices=[("active", "Faol"), ("submitted", "Topshirildi"), ("expired", "Vaqt tugadi"), ("terminated", "Nazorat sabab yopildi")], default="active")
    started_at = models.DateTimeField()
    deadline = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    termination_reason = models.CharField(max_length=160, blank=True)
    result = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-started_at",)
        constraints = [
            models.UniqueConstraint(fields=["user"], condition=Q(status="active"), name="one_active_exam_per_user"),
            models.CheckConstraint(condition=Q(deadline__gt=models.F("started_at")), name="exam_deadline_order"),
        ]
        indexes = [models.Index(fields=["user", "status", "deadline"])]


class ProctoringEvent(models.Model):
    exam = models.ForeignKey(ExamSession, on_delete=models.CASCADE, related_name="events")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    event_id = models.UUIDField(default=uuid.uuid4, unique=True)
    event_type = models.CharField(max_length=50)
    source = models.CharField(max_length=15, choices=[("browser", "Brauzer"), ("server", "Server"), ("camera", "Kamera modeli"), ("simulation", "Demo simulyatsiya")])
    occurred_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(auto_now_add=True)
    details = models.JSONField(default=dict)
    review_status = models.CharField(max_length=20, choices=[("pending", "Tekshirilmagan"), ("confirmed", "Qoidabuzarlik tasdiqlandi"), ("not_confirmed", "Qoidabuzarlik tasdiqlanmadi"), ("needs_attention", "Qo‘shimcha tekshiruv kerak"), ("cleared", "Avvalgi izohlangan holat")], default="pending")
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_proctor_events")
    review_note = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_version = models.PositiveIntegerField(default=0)
    occurrences = models.PositiveIntegerField(default=1)
    last_received_at = models.DateTimeField(null=True, blank=True)
    duplicate_of = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="duplicate_events")

    class Meta:
        ordering = ("-received_at", "-id")
        indexes = [models.Index(fields=["exam", "received_at"]), models.Index(fields=["review_status", "received_at"])]


class ProctorEventReceipt(models.Model):
    client_event_id = models.UUIDField(unique=True)
    event = models.ForeignKey(ProctoringEvent, on_delete=models.CASCADE, related_name="receipts")
    received_at = models.DateTimeField(auto_now_add=True)


class ProctorReviewDecision(models.Model):
    event = models.ForeignKey(ProctoringEvent, on_delete=models.CASCADE, related_name="decisions")
    request_id = models.UUIDField(default=uuid.uuid4, unique=True)
    decision = models.CharField(max_length=20, choices=[("confirmed", "Qoidabuzarlik tasdiqlandi"), ("not_confirmed", "Qoidabuzarlik tasdiqlanmadi"), ("needs_attention", "Qo‘shimcha tekshiruv kerak")])
    previous_decision = models.CharField(max_length=20)
    note = models.TextField()
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    reviewer_name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    policy_applied = models.BooleanField(default=False)

    class Meta:
        ordering = ("created_at", "id")


class ExamCameraConsent(models.Model):
    exam = models.OneToOneField(ExamSession, on_delete=models.CASCADE, related_name="camera_consent")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    granted_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    frame_storage_consent = models.BooleanField(default=False)
    policy_version = models.CharField(max_length=40, default="proctor-camera-1")
    checks_count = models.PositiveIntegerField(default=0)
    last_checked_at = models.DateTimeField(null=True, blank=True)
    last_face_count = models.PositiveIntegerField(null=True, blank=True)
    model_version = models.CharField(max_length=120, blank=True)


class ProctorEvidence(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.OneToOneField(ProctoringEvent, on_delete=models.CASCADE, related_name="evidence")
    image = models.ImageField(storage=proctor_evidence_storage, upload_to=evidence_upload_to, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    purged_at = models.DateTimeField(null=True, blank=True)
    purge_reason = models.CharField(max_length=40, blank=True)


class AuditLog(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=80)
    object_type = models.CharField(max_length=80, blank=True)
    object_id = models.CharField(max_length=100, blank=True)
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-id")
        indexes = [models.Index(fields=["action", "created_at"])]
