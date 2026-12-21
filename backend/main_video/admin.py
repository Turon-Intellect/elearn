from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from core.admin_files import AdminFileMixin
from core.admin_files import AdminFileForm
from django import forms

from .models import (
    Users,
    Group,
    UserPlatformCredential,
    ChatMessage,
    Category,
    Course,
    CourseProgress,
    Section,
    SectionProgress,
    Missiya,
    Vazifa_bajarish,
    Video,
    VideoProgress,
    VideoView,
    VideoRating,
    Comment,
    Quiz,
    Question,
    QuizResult,
    CategoryQuiz,
    CategoryQuizQuestion,
    CategoryQuizSession,
    CategoryQuizGrant,
    CategoryQuizAttempt,
    Elons,
    CertificateType,
    Certificate,
    LessonResource,
    FaceEnrollment,
    ActivityEvent,
)


# ----------------------------
# Users admin
# ----------------------------
class FaceEnrollmentAdminForm(AdminFileForm):
    def clean_reference_image(self):
        image = self.cleaned_data.get("reference_image")
        if image and hasattr(image, "content_type"):
            from .face_verification import FaceVerificationError, _extract_face_feature, _open_image
            try:
                _extract_face_feature(_open_image(image.read(), "Namuna"), "Namuna")
            except FaceVerificationError as exc:
                raise forms.ValidationError(exc.message) from exc
            finally:
                image.seek(0)
        return image


class FaceEnrollmentInline(AdminFileMixin, admin.StackedInline):
    model = FaceEnrollment
    form = FaceEnrollmentAdminForm
    fields = ("reference_image", "enabled")
    extra = 0
    max_num = 1
    verbose_name_plural = "Face ID namuna rasmi"


@admin.register(Users)
class UsersAdmin(AdminFileMixin, UserAdmin):
    form = UserAdmin.form
    inlines = [FaceEnrollmentInline]
    list_display = (
        "id", "hemis_id", "hemis_teacher_id", "first_name",
        "last_name", "birth_date", "group", "role", "is_staff"
    )
    list_filter = ("role", "group", "is_staff", "is_superuser")
    search_fields = ("hemis_id", "=hemis_teacher_id", "first_name", "last_name")
    ordering = ("hemis_id",)

    fieldsets = (
        (None, {"fields": ("hemis_id", "hemis_teacher_id", "password")}),
        ("Personal info", {"fields": ("first_name", "last_name", "birth_date", "group")}),
        ("Permissions", {"fields": ("role", "is_active", "is_staff", "is_superuser")}),
        ("Important dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": (
                "hemis_id", "hemis_teacher_id", "first_name", "last_name",
                "birth_date", "group", "role", "password1", "password2"
            ),
        }),
    )


@admin.register(Group)
class GroupAdmin(admin.ModelAdmin):
    list_display = ("id", "name")
    search_fields = ("name",)
    ordering = ("name",)


@admin.register(UserPlatformCredential)
class UserPlatformCredentialAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "platform_name", "platform_link", "updated_at")
    list_filter = ("updated_at",)
    search_fields = ("user__hemis_id", "platform_name", "platform_link", "username")
    ordering = ("-updated_at", "-id")


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "scope", "sender", "recipient_user", "seen_by_admin", "seen_by_user", "created_at")
    list_filter = ("scope", "seen_by_admin", "seen_by_user", "created_at")
    search_fields = ("sender__hemis_id", "recipient_user__hemis_id", "body")
    ordering = ("-created_at", "-id")


# ----------------------------
# Inline classes
# ----------------------------
class SectionInline(admin.TabularInline):
    model = Section
    extra = 1
    show_change_link = True


class VideoInline(AdminFileMixin, admin.TabularInline):
    model = Video
    extra = 1
    show_change_link = True


class MissiyaInline(AdminFileMixin, admin.TabularInline):
    model = Missiya
    extra = 1
    show_change_link = True


class QuestionInline(admin.TabularInline):
    model = Question
    extra = 1
    show_change_link = True


class QuizResultInline(admin.TabularInline):
    model = QuizResult
    extra = 0
    readonly_fields = (
        "total_questions", "correct_answers", "percent",
        "is_passed", "started_at", "finished_at"
    )
    can_delete = False
    show_change_link = True


class CategoryQuizQuestionInline(admin.TabularInline):
    model = CategoryQuizQuestion
    extra = 0
    fields = ("question", "correct_answer", "created_at")
    readonly_fields = ("created_at",)
    show_change_link = True


class CategoryQuizGrantInline(admin.TabularInline):
    model = CategoryQuizGrant
    extra = 0
    fields = ("user", "group", "is_enabled", "max_attempts", "created_by", "created_at")
    readonly_fields = ("created_at",)
    show_change_link = True


# ----------------------------
# Category / Course / Section / Video
# ----------------------------
@admin.register(Category)
class CategoryAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "title", "created_at")
    search_fields = ("title",)
    ordering = ("title",)


@admin.register(Course)
class CourseAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "title", "get_teachers", "category", "is_blocked", "created_at")
    list_filter = ("is_blocked", "category")
    search_fields = ("title", "teacher__hemis_id", "teacher__first_name", "teacher__last_name")
    inlines = [SectionInline]

    def get_teachers(self, obj):
        return ", ".join(
            [f"{t.first_name} {t.last_name}".strip() or t.hemis_id for t in obj.teacher.all()]
        )
    get_teachers.short_description = "Teachers"


@admin.register(Section)
class SectionAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "title", "course", "order", "is_blocked")
    list_filter = ("is_blocked", "course")
    search_fields = ("title", "course__title")
    ordering = ("course", "order", "id")
    inlines = [VideoInline, MissiyaInline]


class LessonResourceInline(AdminFileMixin, admin.StackedInline):
    model = LessonResource
    fields = ("kind", "title", "file", "lecture_text")
    extra = 0


@admin.register(Video)
class VideoAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "title", "section", "order", "is_blocked")
    list_filter = ("is_blocked", "section__course")
    search_fields = ("title", "section__title", "section__course__title")
    ordering = ("section", "order", "id")
    inlines = [LessonResourceInline]


@admin.register(LessonResource)
class LessonResourceAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("title", "kind", "video", "created_at")
    list_filter = ("kind",)
    search_fields = ("title", "video__title")
    raw_id_fields = ("video",)


@admin.register(FaceEnrollment)
class FaceEnrollmentAdmin(AdminFileMixin, admin.ModelAdmin):
    form = FaceEnrollmentAdminForm
    list_display = ("user", "enabled", "updated_at")
    raw_id_fields = ("user",)
    search_fields = ("user__hemis_id", "user__first_name", "user__last_name")


@admin.register(ActivityEvent)
class ActivityEventAdmin(admin.ModelAdmin):
    list_display = ("user", "event_type", "status", "page", "created_at")
    list_filter = ("event_type", "status", "role_snapshot")
    search_fields = ("user__hemis_id", "page", "metadata")
    readonly_fields = tuple(field.name for field in ActivityEvent._meta.fields)
    ordering = ("-created_at",)

    def has_add_permission(self, request):
        return False


@admin.register(Missiya)
class MissiyaAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "section", "description_preview")
    search_fields = ("section__title", "description")

    def description_preview(self, obj):
        if obj.description:
            return obj.description[:50] + "..." if len(obj.description) > 50 else obj.description
        return ""
    description_preview.short_description = "Description"


@admin.register(Vazifa_bajarish)
class VazifaBajarishAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "user", "missiya", "score", "is_approved", "created_at")
    list_filter = ("is_approved", "created_at", "user__group")
    search_fields = ("user__hemis_id", "missiya__section__title")
    ordering = ("-created_at",)


# ----------------------------
# Progress
# ----------------------------
@admin.register(CourseProgress)
class CourseProgressAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "course", "progress_percent", "is_completed", "completed_at")
    list_filter = ("is_completed", "course", "user__group")
    search_fields = ("user__hemis_id", "course__title")


@admin.register(SectionProgress)
class SectionProgressAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "get_section", "score_percent", "is_completed", "completed_at")
    list_filter = ("is_completed", "user__group")
    search_fields = ("user__hemis_id", "section__title")

    def get_section(self, obj):
        return obj.section.title
    get_section.short_description = "Section"


@admin.register(VideoProgress)
class VideoProgressAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "get_video", "is_completed", "completed_at")
    list_filter = ("is_completed", "user__group")
    search_fields = ("user__hemis_id", "video__title")

    def get_video(self, obj):
        return obj.video.title
    get_video.short_description = "Video"


@admin.register(VideoView)
class VideoViewAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "video", "viewed_at")
    list_filter = ("user__group", "video__section__course")
    search_fields = ("user__hemis_id", "video__title", "video__section__course__title")
    ordering = ("-viewed_at",)


# ----------------------------
# Rating / Comment
# ----------------------------
@admin.register(VideoRating)
class VideoRatingAdmin(admin.ModelAdmin):
    list_display = ("id", "video", "user", "rating", "created_at")
    list_filter = ("rating",)
    search_fields = ("video__title", "user__hemis_id")


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "video", "comment_preview", "created_at")
    list_filter = ("created_at",)
    search_fields = ("user__hemis_id", "comment", "video__title")

    def comment_preview(self, obj):
        return obj.comment[:50] + "..." if len(obj.comment) > 50 else obj.comment
    comment_preview.short_description = "Comment"


# ----------------------------
# Section Quiz
# ----------------------------
@admin.register(Quiz)
class QuizAdmin(admin.ModelAdmin):
    list_display = ("id", "section", "questions_count", "pass_percent", "time_limit", "is_blocked")
    list_filter = ("is_blocked", "section__course")
    search_fields = ("section__title",)
    inlines = [QuestionInline, QuizResultInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(QuizResult)
class QuizResultAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "section_title",
        "correct_answers",
        "total_questions",
        "percent",
        "is_passed",
        "finished_at",
    )
    list_filter = ("is_passed", "quiz__section__course", "created_at")
    search_fields = (
        "user__hemis_id",
        "user__first_name",
        "user__last_name",
        "quiz__section__title",
        "quiz__section__course__title",
    )
    raw_id_fields = ("user", "quiz")
    readonly_fields = ("created_at",)
    ordering = ("-created_at",)
    date_hierarchy = "created_at"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("user", "quiz__section", "quiz__section__course")

    @admin.display(ordering="quiz__section__title", description="Section")
    def section_title(self, obj):
        if obj.quiz and obj.quiz.section:
            return obj.quiz.section.title
        return "-"


# ----------------------------
# Category Quiz
# ----------------------------
@admin.register(CategoryQuiz)
class CategoryQuizAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "title",
        "category",
        "teacher",
        "access_mode",
        "is_blocked",
        "questions_count",
        "max_attempts_per_user",
        "created_at",
    )
    list_filter = ("access_mode", "is_blocked", "category", "teacher", "created_at")
    search_fields = (
        "title",
        "category__title",
        "teacher__hemis_id",
        "teacher__first_name",
        "teacher__last_name",
    )
    raw_id_fields = ("teacher",)
    readonly_fields = ("created_at", "updated_at")
    ordering = ("-created_at",)
    date_hierarchy = "created_at"
    inlines = [CategoryQuizQuestionInline, CategoryQuizGrantInline]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("category", "teacher")


@admin.register(CategoryQuizSession)
class CategoryQuizSessionAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "quiz", "question_count", "is_submitted", "created_at", "submitted_at")
    list_filter = ("is_submitted", "quiz__category", "created_at")
    search_fields = (
        "user__hemis_id",
        "user__first_name",
        "user__last_name",
        "quiz__title",
        "quiz__category__title",
    )
    raw_id_fields = ("user", "quiz")
    readonly_fields = ("question_ids", "created_at", "updated_at", "submitted_at")
    ordering = ("-created_at",)
    date_hierarchy = "created_at"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("user", "quiz__category")

    @admin.display(description="Questions")
    def question_count(self, obj):
        return len(obj.question_ids or [])


@admin.register(CategoryQuizGrant)
class CategoryQuizGrantAdmin(admin.ModelAdmin):
    list_display = ("id", "quiz", "target_display", "is_enabled", "max_attempts", "created_by", "created_at")
    list_filter = ("is_enabled", "quiz__access_mode", "quiz__category", "created_at")
    search_fields = (
        "quiz__title",
        "user__hemis_id",
        "user__first_name",
        "user__last_name",
        "group__name",
        "created_by__hemis_id",
    )
    raw_id_fields = ("quiz", "user", "group", "created_by")
    readonly_fields = ("created_at", "updated_at")
    ordering = ("-created_at",)
    date_hierarchy = "created_at"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("quiz", "user", "group", "created_by")

    @admin.display(description="Target")
    def target_display(self, obj):
        if obj.user_id:
            full_name = obj.user.get_full_name().strip()
            return full_name or obj.user.hemis_id
        if obj.group_id:
            return obj.group.name
        return "-"


@admin.register(CategoryQuizAttempt)
class CategoryQuizAttemptAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "quiz",
        "correct_answers",
        "total_questions",
        "percent",
        "is_passed",
        "time_exceeded",
        "created_at",
    )
    list_filter = ("is_passed", "time_exceeded", "quiz__category", "created_at")
    search_fields = (
        "user__hemis_id",
        "user__first_name",
        "user__last_name",
        "quiz__title",
        "quiz__category__title",
    )
    raw_id_fields = ("user", "quiz")
    readonly_fields = ("question_ids", "created_at")
    ordering = ("-created_at",)
    date_hierarchy = "created_at"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("user", "quiz__category")


@admin.register(CategoryQuizQuestion)
class CategoryQuizQuestionAdmin(admin.ModelAdmin):
    list_display = ("id", "quiz", "question_preview", "correct_answer", "created_at")
    list_filter = ("quiz__category", "quiz", "created_at")
    search_fields = ("question", "quiz__title", "quiz__category__title")
    raw_id_fields = ("quiz",)
    readonly_fields = ("created_at",)
    ordering = ("-created_at",)
    date_hierarchy = "created_at"

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("quiz__category")

    @admin.display(description="Question")
    def question_preview(self, obj):
        return obj.question[:80] + "..." if len(obj.question) > 80 else obj.question


# ----------------------------
# Elons
# ----------------------------
@admin.register(Elons)
class ElonsAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "title", "has_video", "has_rasm", "created_at", "updated_at")
    list_filter = ("created_at", "updated_at")
    search_fields = ("title",)
    readonly_fields = ("created_at", "updated_at")
    ordering = ("-created_at", "-id")

    @admin.display(boolean=True, description="Video")
    def has_video(self, obj):
        return bool(obj.video)

    @admin.display(boolean=True, description="Rasm")
    def has_rasm(self, obj):
        return bool(obj.rasm)


# ----------------------------
# Certificate
# ----------------------------
@admin.register(CertificateType)
class CertificateTypeAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "created_at", "updated_at")
    search_fields = ("title",)
    list_filter = ("created_at",)
    ordering = ("title",)


@admin.register(Certificate)
class CertificateAdmin(AdminFileMixin, admin.ModelAdmin):
    list_display = ("id", "user", "course", "certificate_type", "completed_at", "created_at")
    list_filter = ("certificate_type", "completed_at", "created_at")
    search_fields = ("user__hemis_id", "course__title", "certificate_type__title")
    raw_id_fields = ("user", "course", "category")
    readonly_fields = ("created_at", "public_token")
    ordering = ("-completed_at", "-id")
