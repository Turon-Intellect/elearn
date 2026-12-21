"""User-approved course/group boundaries for existing APIs."""
from django.db.models import Q
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from .access import visible_courses, visible_groups, visible_students, visible_category_quizzes, is_admin

COURSE_PATHS = {"course": "pk", "section": "course", "video": "section__course", "missiya": "section__course", "lessonresource": "video__section__course", "courseprogress": "course", "sectionprogress": "section__course", "videoprogress": "video__section__course", "videorating": "video__section__course", "comment": "video__section__course", "vazifa_bajarish": "missiya__section__course", "quiz": "section__course", "quizresult": "quiz__section__course", "certificate": "course"}
PRIVATE = {"courseprogress", "sectionprogress", "videoprogress", "vazifa_bajarish", "quizresult", "certificate"}

def scope_queryset(qs, user):
    if not getattr(user, "is_authenticated", False):
        return qs.none()
    if is_admin(user):
        return qs
    name = qs.model._meta.model_name
    if name in COURSE_PATHS:
        qs = qs.filter(**{COURSE_PATHS[name] + "__in": visible_courses(user)})
        if name in PRIVATE:
            qs = qs.filter(user=user) if user.role == "student" else qs.filter(user__in=visible_students(user))
        return qs.distinct()
    if name == "category":
        return qs.filter(Q(course__in=visible_courses(user)) | Q(category_quizzes__in=visible_category_quizzes(user))).distinct()
    if name == "group":
        return qs.filter(pk__in=visible_groups(user))
    if name == "users":
        return qs.filter(Q(pk=user.pk) | Q(pk__in=visible_students(user))).distinct()
    if name == "categoryquiz":
        return qs.filter(pk__in=visible_category_quizzes(user))
    if name in ("categoryquizquestion", "categoryquizgrant", "categoryquizattempt"):
        qs = qs.filter(quiz__in=visible_category_quizzes(user))
        return qs.filter(user=user) if name == "categoryquizattempt" and user.role == "student" else qs
    if name == "certificatetype":
        return qs
    return qs.none()

class ScopedLegacyMixin:
    def get_permissions(self):
        return [IsAuthenticated(), *super().get_permissions()]
    def get_queryset(self):
        return scope_queryset(super().get_queryset(), self.request.user)
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in ("GET", "HEAD", "OPTIONS") or is_admin(request.user):
            return
        name = self.queryset.model._meta.model_name
        action = getattr(self, "action", "")
        if name == "video" and action == "playback":
            return
        if action in ("mark_as_watched", "mark_as_completed", "watch", "submit_quiz", "submit", "rate"):
            return
        if name in PRIVATE - {"vazifa_bajarish"} or name in ("certificatetype", "category", "group"):
            raise PermissionDenied("Bu ma’lumotlar server yoki administrator tomonidan boshqariladi.")
        if request.user.role == "leader" or (request.user.role != "teacher" and name not in ("comment", "videorating", "vazifa_bajarish")):
            raise PermissionDenied("Bu amal o‘qituvchi yoki administrator uchun.")
        if name in ("comment", "videorating", "vazifa_bajarish"):
            if action in ("update", "partial_update", "destroy") and self.get_object().user_id != request.user.pk:
                raise PermissionDenied()
            if set(request.data) & {"score", "is_approved", "is_completed", "user"}:
                raise PermissionDenied("Natija yoki foydalanuvchini qo‘lda belgilash mumkin emas.")
    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if self.request.method not in ("GET", "HEAD", "OPTIONS") and not is_admin(self.request.user):
            for name, field in serializer.fields.items():
                relation = getattr(field, "child_relation", field)
                qs = getattr(relation, "queryset", None)
                if qs is not None and not getattr(field, "read_only", False):
                    relation.queryset = qs.filter(pk=self.request.user.pk) if name == "teacher" else scope_queryset(qs, self.request.user)
        return serializer
