from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models, transaction, IntegrityError
from django.db.models import Max, Q
from django.utils import timezone

import random
import uuid
from core.private_storage import private_media_storage


# =========================
# GROUP & USER
# =========================
class Group(models.Model):
    name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name


class Users(AbstractUser):
    hemis_id = models.CharField(max_length=255, unique=True)
    hemis_teacher_id = models.PositiveBigIntegerField(null=True, blank=True, unique=True)

    group = models.ForeignKey(
        Group,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="users",
        related_query_name="user",
    )

    third_name = models.CharField(max_length=255, null=True, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    image = models.URLField(max_length=500, null=True, blank=True)
    kurs = models.CharField(max_length=30, null=True, blank=True)
    avg_mark = models.DecimalField(max_digits=5, decimal_places=2, default=0, null=True, blank=True)

    ROLE_CHOICES = [
        ("student", "Student"),
        ("teacher", "Teacher"),
        ("leader", "Rahbar"),
        ("admin", "Admin"),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="student")

    USERNAME_FIELD = "hemis_id"
    REQUIRED_FIELDS = ["username"]

    def __str__(self):
        full = self.get_full_name().strip()
        return f"{full or self.hemis_id} ({self.role})"


class FaceEnrollment(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="face_enrollment")
    reference_image = models.ImageField(upload_to="faces/", storage=private_media_storage)
    enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return str(self.user)


class UserPlatformCredential(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="platform_credentials",
        related_query_name="platform_credential",
    )
    platform_name = models.CharField(max_length=255)
    platform_link = models.CharField(max_length=500, blank=True)
    username = models.CharField(max_length=255, blank=True)
    from intellect.fields import EncryptedCredentialField
    password = EncryptedCredentialField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(fields=["user", "updated_at"]),
        ]

    def __str__(self):
        return f"{self.user_id}:{self.platform_name}"


class FaceVerificationLog(models.Model):
    class ResourceType(models.TextChoices):
        LOGIN = "login", "Login"
        VIDEO = "video", "Video"
        SECTION_QUIZ = "section_quiz", "Section quiz"
        CATEGORY_QUIZ = "category_quiz", "Category quiz"
        LIVE_QUIZ = "live_quiz", "Live quiz"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="face_verification_logs",
        related_query_name="face_verification_log",
    )
    resource_type = models.CharField(max_length=32, choices=ResourceType.choices)
    resource_id = models.PositiveBigIntegerField()
    is_match = models.BooleanField(default=False)
    similarity_score = models.FloatField(default=0)
    threshold = models.FloatField(default=0)
    failure_streak_after = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField(null=True, blank=True)
    deactivated_account = models.BooleanField(default=False)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["user", "created_at"], name="main_video__user_id_af346b_idx"),
            models.Index(
                fields=["user", "resource_type", "resource_id", "created_at"],
                name="main_video__user_id_8edf64_idx",
            ),
            models.Index(
                fields=["user", "resource_type", "resource_id", "is_match"],
                name="main_video__user_id_1f12e7_idx",
            ),
        ]

    def __str__(self):
        return f"{self.user_id}:{self.resource_type}:{self.resource_id}:{'match' if self.is_match else 'mismatch'}"


class ChatMessage(models.Model):
    class Scope(models.TextChoices):
        TO_ADMIN = "to_admin", "To admin"
        TO_USER = "to_user", "To user"
        BROADCAST = "broadcast", "Broadcast"

    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_chat_messages",
        related_query_name="sent_chat_message",
    )
    recipient_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="received_chat_messages",
        related_query_name="received_chat_message",
    )
    scope = models.CharField(max_length=20, choices=Scope.choices)
    body = models.TextField()
    seen_by_admin = models.BooleanField(default=False)
    seen_by_user = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["scope", "created_at"]),
            models.Index(fields=["recipient_user", "scope", "created_at"]),
            models.Index(fields=["sender", "scope", "created_at"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=(
                    (Q(scope="to_admin") & Q(recipient_user__isnull=True))
                    | (Q(scope="to_user") & Q(recipient_user__isnull=False))
                    | (Q(scope="broadcast") & Q(recipient_user__isnull=True))
                ),
                name="chk_chat_message_scope_target",
            ),
        ]

    def __str__(self):
        return f"{self.scope}:{self.sender_id}->{self.recipient_user_id or 'all'}"


# =========================
# CATEGORY
# =========================
class Category(models.Model):
    title = models.CharField(max_length=255)
    img = models.ImageField(upload_to="category/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("created_at",)
        verbose_name_plural = "Categories"

    def __str__(self):
        return self.title


# ============================================================
# ===============  CATEGORY-BASED QUIZ (INDEPENDENT) ==========
# ============================================================

class CategoryQuiz(models.Model):
    """
    Category-ga bog'langan mustaqil test.
    Section/Course/Video ga bog'liq emas.
    """

    class AccessMode(models.TextChoices):
        PUBLIC = "public", "Public (hamma ko'radi)"
        SELECTED = "selected", "Selected (faqat grant berilgan)"

    title = models.CharField(max_length=255)
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="category_quizzes")

    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="owned_category_quizzes",
        related_query_name="owned_category_quiz",
        limit_choices_to={"role": "teacher"},
    )

    # HARD BLOCK: True bo'lsa HECH KIM start qila olmaydi (siz talabi)
    is_blocked = models.BooleanField(default=False)

    access_mode = models.CharField(
        max_length=20,
        choices=AccessMode.choices,
        default=AccessMode.PUBLIC
    )

    available_from = models.DateTimeField(null=True, blank=True)
    available_until = models.DateTimeField(null=True, blank=True)

    pass_percent = models.PositiveSmallIntegerField(default=60)
    time_limit_minutes = models.PositiveIntegerField(default=20)
    questions_count = models.PositiveIntegerField(default=10)

    max_attempts_per_user = models.PositiveSmallIntegerField(default=1)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["category", "access_mode", "is_blocked"]),
            models.Index(fields=["teacher", "created_at"]),
        ]

    def __str__(self):
        return f"{self.title} (cat={self.category_id})"

    def is_open_by_time(self, now=None):
        now = now or timezone.now()
        if self.available_from and now < self.available_from:
            return False, "Quiz hali ochilmagan."
        if self.available_until and now > self.available_until:
            return False, "Quiz muddati tugagan."
        return True, "OK"

    def attempts_used(self, user):
        return self.category_attempts.filter(user=user).count()

    def _grant_for_user_or_group(self, user):
        ug = self.category_grants.filter(user=user).first()
        if ug:
            return ug
        group_id = getattr(user, "group_id", None)
        if group_id:
            gg = self.category_grants.filter(group_id=group_id).first()
            if gg:
                return gg
        return None

    def is_user_allowed(self, user):
        if user.role in ("admin", "teacher"):
            return True

        grant = self._grant_for_user_or_group(user)

        if self.access_mode == self.AccessMode.SELECTED:
            return bool(grant and grant.is_enabled)

        # public mode
        if grant and not grant.is_enabled:
            return False
        return True

    def effective_max_attempts(self, user):
        grant = self._grant_for_user_or_group(user)

        if self.access_mode == self.AccessMode.SELECTED:
            if not grant or not grant.is_enabled:
                return 0
        else:
            if grant and not grant.is_enabled:
                return 0

        if grant and grant.max_attempts is not None:
            return int(grant.max_attempts)

        return int(self.max_attempts_per_user)

    def can_start(self, user, now=None):
        now = now or timezone.now()

        if self.is_blocked:
            return False, "Quiz global bloklangan.", {}

        # Time window all roles uchun majburiy: available_from oldin yoki available_until dan keyin start bo'lmaydi.
        ok, reason = self.is_open_by_time(now)
        if not ok:
            return False, reason, {"available_from": self.available_from, "available_until": self.available_until}

        if user.role == "student":
            if not self.is_user_allowed(user):
                return False, "Sizga bu quiz ruxsat etilmagan.", {}

            max_a = self.effective_max_attempts(user)
            used = self.attempts_used(user)

            if max_a <= 0:
                return False, "Sizga bu quiz ruxsat etilmagan.", {"max_attempts": 0, "attempts_used": used}

            if used >= max_a:
                return False, "Urinish limiti tugagan. Qayta ochish uchun teacher/admin kerak.", {
                    "max_attempts": max_a, "attempts_used": used
                }

            return True, None, {"max_attempts": max_a, "attempts_used": used}

        return True, None, {}


class CategoryQuizGrant(models.Model):
    """
    CategoryQuiz uchun user yoki group grant.
    """
    quiz = models.ForeignKey(CategoryQuiz, on_delete=models.CASCADE, related_name="category_grants")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True, blank=True,
        related_name="category_quiz_user_grants",
        related_query_name="category_quiz_user_grant",
    )
    group = models.ForeignKey(
        Group,
        on_delete=models.CASCADE,
        null=True, blank=True,
        related_name="category_quiz_group_grants",
        related_query_name="category_quiz_group_grant",
    )

    is_enabled = models.BooleanField(default=True)
    max_attempts = models.PositiveSmallIntegerField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name="created_category_quiz_grants",
        related_query_name="created_category_quiz_grant",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            # ✅ Django versiya mos: check emas, condition ishlatamiz
            models.CheckConstraint(
                condition=(
                    (Q(user__isnull=False) & Q(group__isnull=True)) |
                    (Q(user__isnull=True) & Q(group__isnull=False))
                ),
                name="chk_category_quiz_grant_target"
            ),
            models.UniqueConstraint(
                fields=["quiz", "user"],
                condition=Q(user__isnull=False),
                name="uniq_catquiz_user_grant"
            ),
            models.UniqueConstraint(
                fields=["quiz", "group"],
                condition=Q(group__isnull=False),
                name="uniq_catquiz_group_grant"
            ),
        ]
        indexes = [
            models.Index(fields=["quiz", "is_enabled"]),
            models.Index(fields=["quiz", "user"]),
            models.Index(fields=["quiz", "group"]),
        ]

    def __str__(self):
        t = f"user={self.user_id}" if self.user_id else f"group={self.group_id}"
        return f"Grant quiz={self.quiz_id} {t} enabled={self.is_enabled} max={self.max_attempts}"


class CategoryQuizQuestion(models.Model):
    quiz = models.ForeignKey(CategoryQuiz, on_delete=models.CASCADE, related_name="category_questions")
    question = models.TextField(max_length=600)

    option1 = models.CharField(max_length=255)
    option2 = models.CharField(max_length=255)
    option3 = models.CharField(max_length=255)
    option4 = models.CharField(max_length=255)

    correct_answer = models.CharField(max_length=1, choices=[("1", "1"), ("2", "2"), ("3", "3"), ("4", "4")])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["quiz", "created_at"])]

    def __str__(self):
        return f"Q{self.id} quiz={self.quiz_id}"


class CategoryQuizSessionManager(models.Manager):
    def get_active(self, user, quiz):
        return self.filter(user=user, quiz=quiz, is_submitted=False).order_by("-created_at").first()

    def get_or_create_active(self, user, quiz):
        session = self.get_active(user, quiz)

        all_ids = list(quiz.category_questions.values_list("id", flat=True))
        k = min(int(quiz.questions_count or 0), len(all_ids))

        if session:
            valid = [qid for qid in (session.question_ids or []) if qid in all_ids]
            if len(valid) != k:
                session.question_ids = random.sample(all_ids, k) if k else []
            else:
                session.question_ids = valid
            session.save(update_fields=["question_ids", "updated_at"])
            return session

        selected = random.sample(all_ids, k) if k else []

        with transaction.atomic():
            try:
                return self.create(user=user, quiz=quiz, question_ids=selected)
            except IntegrityError:
                return self.get_active(user, quiz)


class CategoryQuizSession(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="category_quiz_sessions",
        related_query_name="category_quiz_session",
    )
    quiz = models.ForeignKey(CategoryQuiz, on_delete=models.CASCADE, related_name="category_sessions")
    question_ids = models.JSONField(default=list)
    is_submitted = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    objects = CategoryQuizSessionManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "quiz"],
                condition=Q(is_submitted=False),
                name="uniq_active_catquiz_session"
            )
        ]
        indexes = [
            models.Index(fields=["user", "quiz", "is_submitted", "created_at"])
        ]

    def __str__(self):
        return f"{self.user_id}|quiz={self.quiz_id}|submitted={self.is_submitted}"


class CategoryQuizAttempt(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="category_quiz_attempts",
        related_query_name="category_quiz_attempt",
    )
    quiz = models.ForeignKey(CategoryQuiz, on_delete=models.CASCADE, related_name="category_attempts")

    total_questions = models.PositiveIntegerField()
    correct_answers = models.PositiveIntegerField()
    percent = models.FloatField()
    is_passed = models.BooleanField(default=False)

    time_exceeded = models.BooleanField(default=False)
    question_ids = models.JSONField(default=list)

    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["quiz", "created_at"]),
            models.Index(fields=["user", "quiz", "created_at"]),
        ]

    def __str__(self):
        return f"user={self.user_id} quiz={self.quiz_id} percent={self.percent}"


# =========================
# COURSE
# =========================
class Course(models.Model):
    title = models.CharField(max_length=255)
    teacher = models.ManyToManyField(
        Users,
        limit_choices_to={"role": "teacher"},
        blank=True,
        related_name="teaching_courses",
    )
    category = models.ForeignKey(Category, on_delete=models.CASCADE)
    img = models.ImageField(upload_to="courses/", null=True, blank=True)
    author = models.CharField(max_length=255)
    video = models.FileField(upload_to="courses/", null=True, blank=True)
    is_blocked = models.BooleanField(default=False)
    small_description = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title


class CourseProgress(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="course_progresses")
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="progresses")
    progress_percent = models.PositiveSmallIntegerField(default=0)
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "course"], name="uniq_user_course_progress")
        ]


# =========================
# SECTION / MISSIYA / VAZIFA
# =========================
class Section(models.Model):
    title = models.CharField(max_length=255)
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="sections")
    small_description = models.TextField()
    is_blocked = models.BooleanField(default=False)
    order = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]

    def save(self, *args, **kwargs):
        if self.order is None:
            last_order = Section.objects.filter(course=self.course).aggregate(max_order=Max("order"))["max_order"]
            self.order = (last_order or 0) + 1
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

    def is_first_section(self):
        first_id = (
            Section.objects.filter(course=self.course)
            .order_by("order", "id")
            .values_list("id", flat=True)
            .first()
        )
        return self.id == first_id

    def check_access(self, user):
        from intellect.access import can_view_course
        if not can_view_course(user, self.course):
            return False
        if user.role in ["admin", "teacher"]:
            return True

        if self.course.is_blocked or self.is_blocked:
            return False

        prev_section = (
            Section.objects.filter(course=self.course, order__lt=self.order)
            .order_by("-order", "-id")
            .first()
        )

        if not prev_section:
            return True

        return SectionProgress.objects.filter(
            user=user,
            section=prev_section,
            is_completed=True
        ).exists()



    def get_ordered_videos(self):
        return self.videos.order_by("order", "id")

    def get_uncompleted_videos(self, user):
        videos = list(self.get_ordered_videos())
        if not videos:
            return []

        completed_ids = set(
            VideoProgress.objects.filter(
                user=user,
                video__in=videos,
                is_completed=True,
            ).values_list("video_id", flat=True)
        )
        return [video for video in videos if video.id not in completed_ids]

    def has_completed_all_videos(self, user):
        return len(self.get_uncompleted_videos(user)) == 0

    def unlock_next_section(self):
        next_section = (
            Section.objects.filter(course=self.course, order__gt=self.order)
            .order_by("order", "id")
            .first()
        )
        if not next_section:
            return None, None

        if next_section.is_blocked:
            next_section.is_blocked = False
            next_section.save(update_fields=["is_blocked"])

        first_video = next_section.videos.order_by("order", "id").first()
        if first_video and first_video.is_blocked:
            first_video.is_blocked = False
            first_video.save(update_fields=["is_blocked"])

        return next_section, first_video


class SectionProgress(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="section_progresses")
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="progresses")
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)
    score_percent = models.FloatField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "section"], name="uniq_user_section_progress")
        ]


class Missiya(models.Model):
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="missiyas")
    description = models.TextField(null=True, blank=True)
    file = models.FileField(upload_to="missiya/", null=True, blank=True)

    def __str__(self):
        return f"Missiya #{self.id} (section={self.section_id})"


class Vazifa_bajarish(models.Model):
    file = models.FileField(upload_to="vazifalar/", null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    score = models.PositiveSmallIntegerField(default=0)
    is_approved = models.BooleanField(default=False)
    missiya = models.ForeignKey(Missiya, on_delete=models.CASCADE, related_name="vazifalar")
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="vazifa_submissions")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


# =========================
# VIDEO
# =========================
class Video(models.Model):
    title = models.CharField(max_length=255)
    video_file = models.FileField(upload_to="videos/")
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="videos")
    small_description = models.TextField(null=True, blank=True)
    is_blocked = models.BooleanField(default=False)
    order = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]

    def save(self, *args, **kwargs):
        if self.order is None:
            last_order = Video.objects.filter(section=self.section).aggregate(max_order=Max("order"))["max_order"]
            self.order = (last_order or 0) + 1
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

    def is_first_video(self):
        first_id = (
            Video.objects.filter(section=self.section)
            .order_by("order", "id")
            .values_list("id", flat=True)
            .first()
        )
        return self.id == first_id

    def get_next_video(self):
        return Video.objects.filter(section=self.section).filter(Q(order__gt=self.order) | Q(order=self.order, pk__gt=self.pk)).order_by("order", "id").first()

    def check_video_access(self, user):
        from intellect.access import can_view_course
        if not can_view_course(user, self.section.course):
            return False
        if user.role in ["admin", "teacher"]:
            return True

        # Avval section ochiqmi?
        if not self.section.check_access(user):
            return False

        if self.is_blocked:
            return False

        # Tugatilgan video har doim qayta ochiladi
        if VideoProgress.objects.filter(user=user, video=self, is_completed=True).exists():
            return True

        # Section ichidagi birinchi video
        if self.is_first_video():
            return True

        # Section ichidagi oldingi video tugagan bo'lishi kerak
        previous_video = (
            Video.objects
            .filter(section=self.section)
            .filter(Q(order__lt=self.order) | Q(order=self.order, pk__lt=self.pk))
            .order_by("-order", "-id")
            .first()
        )
        if not previous_video:
            return False

        return VideoProgress.objects.filter(
            user=user,
            video=previous_video,
            is_completed=True
        ).exists()

class LessonResource(models.Model):
    class Kind(models.TextChoices):
        PRESENTATION = "presentation", "Mavzu prezentatsiyasi"
        LECTURE = "lecture", "Ma’ruza matni"
        LITERATURE = "literature", "Foydali adabiyotlar"
        SOFTWARE = "software", "Dasturlar"

    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="resources")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    title = models.CharField(max_length=255)
    file = models.FileField(upload_to="lessons/", storage=private_media_storage, blank=True)
    lecture_text = models.TextField(blank=True)
    external_url = models.URLField(max_length=2048, blank=True, default="")
    original_filename = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("kind", "id")

    def __str__(self):
        return self.title


class VideoProgress(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="video_progresses")
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="progresses")
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "video"], name="uniq_user_video_progress")
        ]


class VideoView(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="video_views")
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="view_events")
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "video"], name="uniq_user_video_view")]
        indexes = [models.Index(fields=["video", "viewed_at"]), models.Index(fields=["user", "viewed_at"])]


class VideoPlaybackState(models.Model):
    """Server checkpoints for sequential learning; never granted by localStorage."""
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="playback_states")
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="playback_states")
    duration_seconds = models.FloatField()
    max_position_seconds = models.FloatField(default=0)
    position_seconds = models.FloatField(default=0)
    credit_seconds = models.FloatField(default=0.5)
    is_playing = models.BooleanField(default=False)
    saw_end = models.BooleanField(default=False)
    media_signature = models.CharField(max_length=100)
    last_tick_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "video"], name="uniq_user_video_playback")]

class VideoRating(models.Model):
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="ratings")
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="video_ratings")
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "video"], name="uniq_user_video_rating")
        ]


class Comment(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="video_comments")
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name="comments")
    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


# =========================
# SECTION QUIZ / SESSION / RESULT
# =========================
class Quiz(models.Model):
    section = models.OneToOneField(Section, related_name="quiz", on_delete=models.SET_NULL, null=True, blank=True)
    is_blocked = models.BooleanField(default=True)
    pass_percent = models.PositiveSmallIntegerField(default=60)
    time_limit = models.PositiveIntegerField(default=20)
    questions_count = models.PositiveIntegerField(default=10)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Quiz - {self.section.title if self.section else 'No section'}"

    def unlock_for_completed_videos(self, user):
        if not self.section_id:
            return False
        all_videos_completed = self.section.has_completed_all_videos(user)
        if self.is_blocked and all_videos_completed:
            self.is_blocked = False
            self.save(update_fields=["is_blocked"])
        return all_videos_completed and not self.is_blocked

    def get_access_state(self, user):
        from intellect.access import can_view_course
        if not self.section_id or not can_view_course(user, self.section.course):
            return False, "Kurs sizga biriktirilmagan.", []
        if user.role in ["admin", "teacher"]:
            return True, None, []

        if not self.section:
            return False, "Test sectionga ulanmagan.", []

        missing_videos = self.section.get_uncompleted_videos(user)
        if missing_videos:
            return False, "Avval sectiondagi barcha videolarni ko'rib chiqing.", missing_videos

        self.unlock_for_completed_videos(user)
        if self.is_blocked:
            return False, "Test hozircha bloklangan.", []

        return True, None, []


class QuizSessionManager(models.Manager):
    def get_active(self, user, quiz):
        return self.filter(user=user, quiz=quiz, is_submitted=False).order_by("-created_at").first()

    def get_or_create_active(self, user, quiz):
        session = self.get_active(user, quiz)
        all_ids = list(quiz.questions.order_by("id").values_list("id", flat=True))
        k = min(int(quiz.questions_count or 0), len(all_ids))

        if session:
            valid = [qid for qid in (session.question_ids or []) if qid in all_ids]
            session.question_ids = random.sample(all_ids, k) if len(valid) != k else valid
            session.save(update_fields=["question_ids", "updated_at"])
            return session

        selected = random.sample(all_ids, k) if k else []
        return self.create(user=user, quiz=quiz, question_ids=selected)


class QuizSession(models.Model):
    user = models.ForeignKey(
        Users,
        on_delete=models.CASCADE,
        related_name="section_quiz_sessions",
        related_query_name="section_quiz_session",
    )
    quiz = models.ForeignKey(Quiz, on_delete=models.CASCADE, related_name="sessions")
    question_ids = models.JSONField(default=list)
    is_submitted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    objects = QuizSessionManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "quiz"],
                condition=Q(is_submitted=False),
                name="uniq_active_section_quiz_session",
            )
        ]
        indexes = [models.Index(fields=["user", "quiz", "is_submitted", "created_at"])]

    def __str__(self):
        return f"{self.user.hemis_id} | quiz={self.quiz_id} | submitted={self.is_submitted}"


class Question(models.Model):
    quiz = models.ForeignKey(Quiz, on_delete=models.CASCADE, related_name="questions")
    question = models.TextField(max_length=600)
    option1 = models.CharField(max_length=255)
    option2 = models.CharField(max_length=255)
    option3 = models.CharField(max_length=255)
    option4 = models.CharField(max_length=255)
    correct_answer = models.CharField(max_length=1, choices=[("1","Option1"),("2","Option2"),("3","Option3"),("4","Option4")])
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.question


class QuizResult(models.Model):
    user = models.ForeignKey(
        Users,
        on_delete=models.CASCADE,
        related_name="section_quiz_results",
        related_query_name="section_quiz_result",
    )
    quiz = models.ForeignKey(Quiz, on_delete=models.CASCADE, related_name="results")

    total_questions = models.PositiveIntegerField()
    correct_answers = models.PositiveIntegerField()
    percent = models.FloatField()
    is_passed = models.BooleanField(default=False)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        sec_title = self.quiz.section.title if self.quiz and self.quiz.section else "No section"
        return f"{self.user.hemis_id} - {sec_title} - {self.percent}%"


# =========================
# CERTIFICATE TYPE
# =========================
class CertificateType(models.Model):
    """Sertifikat turi (masalan: Completion, Achievement, Excellence)"""
    title = models.CharField(max_length=100, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Sertifikat Turi"
        verbose_name_plural = "Sertifikat Turlari"
        ordering = ["title"]

    def __str__(self):
        return self.title


# =========================
# CERTIFICATE
# =========================
class Certificate(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="certificates")
    certificate_type = models.ForeignKey(
        CertificateType,
        on_delete=models.PROTECT,
        related_name="certificates",
        null=True,
        blank=True
    )
    qayerdan_oldi = models.CharField(null=True, blank=True, max_length=255)
    qachon_oldi = models.CharField(null=True, blank=True, max_length=255)
    nima_uchun_oldi = models.CharField(null=True, blank=True, max_length=255)
    soha = models.CharField(null=True, blank=True, max_length=255)
    pdf = models.FileField(null=True, blank=True)
    qr_code_image = models.ImageField(upload_to="certificates/qr/", null=True, blank=True)
    public_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, db_index=True)
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="certificates", null=True, blank=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True)
    completed_at = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "course"], name="uniq_user_course_certificate")
        ]

    def __str__(self):
        course_title = self.course.title if self.course else "No course"
        return f"{self.user.hemis_id} - {course_title} - {self.completed_at.date()}"

    @property
    def student_name(self):
        return f"{self.user.first_name} {self.user.last_name}".strip()


# =========================
# LIVE MONITORING / ACTIVITY
# =========================
class ActivityEvent(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="activity_events")
    role_snapshot = models.CharField(max_length=20, blank=True, default="")
    event_type = models.CharField(max_length=64, db_index=True)
    source = models.CharField(max_length=20, blank=True, default="backend")
    client_session_id = models.CharField(max_length=64, blank=True, default="")
    tab_id = models.CharField(max_length=64, blank=True, default="")
    page = models.CharField(max_length=120, blank=True, default="")
    status = models.CharField(max_length=64, blank=True, default="")
    question_ref = models.CharField(max_length=64, blank=True, default="")
    current_second = models.PositiveIntegerField(null=True, blank=True)
    watch_percent = models.FloatField(null=True, blank=True)
    score_percent = models.FloatField(null=True, blank=True)
    is_passed = models.BooleanField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_events")
    section = models.ForeignKey(Section, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_events")
    video = models.ForeignKey(Video, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_events")
    section_quiz = models.ForeignKey(Quiz, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_events")
    category_quiz = models.ForeignKey(CategoryQuiz, null=True, blank=True, on_delete=models.SET_NULL, related_name="activity_events")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["event_type", "created_at"]),
            models.Index(fields=["video", "created_at"]),
            models.Index(fields=["course", "created_at"]),
            models.Index(fields=["section_quiz", "created_at"]),
            models.Index(fields=["category_quiz", "created_at"]),
        ]
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.user_id}:{self.event_type}@{self.created_at.isoformat()}"


class LivePresence(models.Model):
    user = models.ForeignKey(Users, on_delete=models.CASCADE, related_name="live_presences")
    role_snapshot = models.CharField(max_length=20, blank=True, default="")
    client_session_id = models.CharField(max_length=64, blank=True, default="")
    tab_id = models.CharField(max_length=64, blank=True, default="")
    activity_type = models.CharField(max_length=64, blank=True, default="idle")
    status = models.CharField(max_length=64, blank=True, default="online")
    page = models.CharField(max_length=120, blank=True, default="")
    question_ref = models.CharField(max_length=64, blank=True, default="")
    current_second = models.PositiveIntegerField(null=True, blank=True)
    watch_percent = models.FloatField(null=True, blank=True)
    score_percent = models.FloatField(null=True, blank=True)
    is_passed = models.BooleanField(null=True, blank=True)
    is_online = models.BooleanField(default=True)
    metadata = models.JSONField(default=dict, blank=True)
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, related_name="live_presences")
    section = models.ForeignKey(Section, null=True, blank=True, on_delete=models.SET_NULL, related_name="live_presences")
    video = models.ForeignKey(Video, null=True, blank=True, on_delete=models.SET_NULL, related_name="live_presences")
    section_quiz = models.ForeignKey(Quiz, null=True, blank=True, on_delete=models.SET_NULL, related_name="live_presences")
    category_quiz = models.ForeignKey(CategoryQuiz, null=True, blank=True, on_delete=models.SET_NULL, related_name="live_presences")
    connected_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "client_session_id", "tab_id"],
                name="uniq_live_presence_per_tab",
            )
        ]
        indexes = [
            models.Index(fields=["user", "is_online", "last_seen_at"]),
            models.Index(fields=["course", "is_online", "last_seen_at"]),
            models.Index(fields=["video", "is_online", "last_seen_at"]),
            models.Index(fields=["section_quiz", "is_online", "last_seen_at"]),
            models.Index(fields=["category_quiz", "is_online", "last_seen_at"]),
        ]
        ordering = ["-last_seen_at", "-id"]

    def __str__(self):
        return f"{self.user_id}:{self.activity_type}:{self.status}"

    @property
    def course_title(self):
        return self.course.title if self.course else None

    @property
    def category_title(self):
        return self.category.title if self.category else None

    @property
    def teacher_names(self):
        if not self.course:
            return ""
        teachers = self.course.teacher.all()
        return ", ".join([f"{t.first_name} {t.last_name}".strip() for t in teachers])




class Elons(models.Model):
    title = models.CharField(max_length=255)
    video = models.FileField(upload_to="elom_videos/", null=True, blank=True)
    rasm = models.ImageField(upload_to="elom_rasm/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title
