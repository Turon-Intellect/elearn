from django.db.models import Q, Prefetch
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from main_video.models import Missiya, Vazifa_bajarish
from .access import can_manage_course, visible_courses, visible_students, target_matches, is_admin, course_students
from .materials import validate_audience
from .models import AssignmentPolicy, Notification
from .planning import IntellectPagination
from .audit import audit

def scoped_assignments(user):
    qs = Missiya.objects.filter(policy__isnull=False).select_related("section__course", "policy__author").prefetch_related(
        "policy__groups", "policy__students",
        Prefetch("vazifalar", queryset=Vazifa_bajarish.objects.filter(user=user).order_by("-created_at"), to_attr="own_submissions"),
    )
    if is_admin(user):
        return qs
    if user.role == "teacher":
        return qs.filter(section__course__teacher=user).distinct()
    if user.role == "student":
        return qs.filter(pk__in=[obj.pk for obj in qs.filter(section__course__in=visible_courses(user)) if target_matches(user, obj.policy)])
    return qs.none()

class AssignmentSerializer(serializers.ModelSerializer):
    due_at = serializers.DateTimeField(required=False, allow_null=True)
    group_ids = serializers.ListField(child=serializers.IntegerField(), required=False, write_only=True)
    student_ids = serializers.ListField(child=serializers.IntegerField(), required=False, write_only=True)
    audience = serializers.SerializerMethodField()
    course_title = serializers.CharField(source="section.course.title", read_only=True)
    section_title = serializers.CharField(source="section.title", read_only=True)
    author_name = serializers.SerializerMethodField()
    course_url = serializers.SerializerMethodField()
    submission = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()
    class Meta:
        model = Missiya
        fields = ("id", "section", "description", "due_at", "group_ids", "student_ids", "audience",
                  "course_title", "section_title", "author_name", "course_url", "submission", "is_overdue")
    def get_is_overdue(self, obj):
        return bool(obj.policy.due_at and obj.policy.due_at < timezone.now() and not getattr(obj, "own_submissions", []))
    def get_author_name(self, obj):
        author = obj.policy.author
        return author.get_full_name().strip() or author.username if author else ""
    def get_course_url(self, obj):
        course = obj.section.course
        return f"/categories/courses/{course.category_id}/videos/{course.pk}"
    def get_submission(self, obj):
        submissions = getattr(obj, "own_submissions", None)
        item = submissions[0] if submissions else None
        if item is None:
            return None
        return {"id": item.pk, "is_approved": item.is_approved, "score": item.score,
                "submitted_at": item.created_at}
    def get_audience(self, obj):
        return {"groups": list(obj.policy.groups.values_list("id", flat=True)), "students": list(obj.policy.students.values_list("id", flat=True))}
    def to_representation(self, obj):
        result = super().to_representation(obj)
        result["due_at"] = obj.policy.due_at
        return result
    def validate(self, attrs):
        from main_video.models import Group, Users
        section = attrs.get("section", getattr(self.instance, "section", None))
        if not can_manage_course(self.context["request"].user, section.course):
            raise PermissionDenied()
        self.targets = {}
        for field, model in (("group_ids", Group), ("student_ids", Users)):
            ids = attrs.pop(field, None)
            if ids is not None:
                found = list(model.objects.filter(pk__in=ids))
                if len(found) != len(set(ids)):
                    raise serializers.ValidationError("Auditoriya topilmadi.")
                self.targets[field] = found
        current = getattr(self.instance, "policy", None)
        validate_audience(self.context["request"].user, section.course, self.targets.get("group_ids", list(current.groups.all()) if current else []), self.targets.get("student_ids", list(current.students.all()) if current else []))
        self.due = attrs.pop("due_at", current.due_at if current else None)
        return attrs
    def create(self, attrs):
        obj = super().create(attrs)
        AssignmentPolicy.objects.create(assignment=obj, author=self.context["request"].user, due_at=self.due)
        return self.update_targets(obj)
    def update(self, obj, attrs):
        return self.update_targets(super().update(obj, attrs))
    def update_targets(self, obj):
        policy = obj.policy
        policy.due_at = self.due
        policy.save()
        for key, attr in (("group_ids", "groups"), ("student_ids", "students")):
            if key in self.targets:
                getattr(policy, attr).set(self.targets[key])
        for user in course_students(obj.section.course):
            if target_matches(user, policy):
                Notification.objects.get_or_create(dedup_key=f"assignment:{obj.pk}:{user.pk}", defaults={"user": user, "title": "Yangi topshiriq", "body": (obj.description or "")[:300], "url": "/intellect/assignments"})
        audit(self.context["request"].user, "assignment.saved", obj)
        return obj

class AssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = AssignmentSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination
    def get_queryset(self):
        queryset = scoped_assignments(self.request.user)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(Q(description__icontains=search) | Q(section__course__title__icontains=search))
        return queryset.order_by("-id")
    def perform_destroy(self, obj):
        if not can_manage_course(self.request.user, obj.section.course):
            raise PermissionDenied()
        audit(self.request.user, "assignment.deleted", obj)
        obj.delete()

class WorkSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)
    class Meta:
        model = Vazifa_bajarish
        fields = ("id", "missiya", "user", "user_name", "description", "score", "is_approved", "created_at")
        read_only_fields = ("user", "score", "is_approved", "created_at")
    def validate_missiya(self, obj):
        if self.context["request"].user.role != "student" or not scoped_assignments(self.context["request"].user).filter(pk=obj.pk).exists():
            raise PermissionDenied()
        return obj

class WorkViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "head", "options"]
    serializer_class = WorkSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination
    def get_queryset(self):
        qs = Vazifa_bajarish.objects.filter(missiya__in=scoped_assignments(self.request.user)).select_related("user", "missiya__section__course")
        return qs.filter(user=self.request.user) if self.request.user.role == "student" else qs.filter(user__in=visible_students(self.request.user))
    def perform_create(self, serializer):
        if Vazifa_bajarish.objects.filter(missiya=serializer.validated_data["missiya"], user=self.request.user).exists():
            raise serializers.ValidationError("Javob allaqachon yuborilgan.")
        serializer.save(user=self.request.user)
    @action(detail=True, methods=["post"])
    def grade(self, request, pk=None):
        obj = self.get_object()
        if not can_manage_course(request.user, obj.missiya.section.course):
            raise PermissionDenied()
        field = serializers.IntegerField(min_value=0, max_value=100)
        obj.score = field.run_validation(request.data.get("score"))
        obj.is_approved = True
        obj.save()
        audit(request.user, "assignment.graded", obj, {"score": obj.score})
        return Response(self.get_serializer(obj).data)
