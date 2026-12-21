from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .access import can_manage_course, is_admin, target_matches, visible_courses, visible_students
from .audit import audit
from .materials import validate_audience
from .models import LegalCase, CaseSubmission, Notification
from .planning import IntellectPagination

def visible_cases(user):
    qs = LegalCase.objects.select_related("course", "section", "author").prefetch_related("groups", "students")
    if is_admin(user):
        return qs
    if user.role == "teacher":
        return qs.filter(course__teacher=user).distinct()
    if user.role == "student":
        ids = [obj.pk for obj in qs.filter(course__in=visible_courses(user), is_published=True) if target_matches(user, obj)]
        return qs.filter(pk__in=ids)
    return qs.none()

class CaseSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True)
    class Meta:
        model = LegalCase
        fields = ("id", "title", "description", "questions", "course", "course_title", "section", "difficulty", "author", "groups", "students", "is_published", "is_demo", "created_at")
        read_only_fields = ("author", "created_at")

    def validate(self, attrs):
        obj = self.instance
        course = attrs.get("course", getattr(obj, "course", None))
        if not course or not can_manage_course(self.context["request"].user, course):
            raise PermissionDenied("Faqat o‘z kursingizga keys joylashtiring.")
        section = attrs.get("section", getattr(obj, "section", None))
        if section and section.course_id != course.pk:
            raise serializers.ValidationError({"section": "Mavzu kursga mos emas."})
        questions = attrs.get("questions", getattr(obj, "questions", []))
        if not isinstance(questions, list) or not 1 <= len(questions) <= 20 or any(not isinstance(q, str) or not q.strip() or len(q) > 1000 for q in questions):
            raise serializers.ValidationError({"questions": "1–20 ta matnli savol kiriting."})
        validate_audience(self.context["request"].user, course, attrs.get("groups", list(obj.groups.all()) if obj else []), attrs.get("students", list(obj.students.all()) if obj else []))
        return attrs

class SubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.username", read_only=True)
    case_title = serializers.CharField(source="case.title", read_only=True)
    class Meta:
        model = CaseSubmission
        fields = ("id", "case", "case_title", "student", "student_name", "answer", "grade", "feedback", "reviewer", "submitted_at", "reviewed_at")
        read_only_fields = ("student", "grade", "feedback", "reviewer", "submitted_at", "reviewed_at")

    def validate_case(self, value):
        if self.context["request"].user.role != "student" or not visible_cases(self.context["request"].user).filter(pk=value.pk).exists():
            raise PermissionDenied("Keys sizga biriktirilmagan.")
        return value

class CaseViewSet(viewsets.ModelViewSet):
    permission_classes = (IsAuthenticated,)
    serializer_class = CaseSerializer
    pagination_class = IntellectPagination
    def get_queryset(self):
        qs = visible_cases(self.request.user)
        if self.request.query_params.get("course"):
            qs = qs.filter(course_id=self.request.query_params["course"])
        return qs
    def perform_create(self, serializer):
        obj = serializer.save(author=self.request.user)
        audit(self.request.user, "case.created", obj)
    def perform_update(self, serializer):
        obj = serializer.save()
        audit(self.request.user, "case.updated", obj)
    def perform_destroy(self, obj):
        if not can_manage_course(self.request.user, obj.course):
            raise PermissionDenied()
        audit(self.request.user, "case.deleted", obj)
        obj.delete()

class SubmissionViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "head", "options"]
    permission_classes = (IsAuthenticated,)
    serializer_class = SubmissionSerializer
    pagination_class = IntellectPagination
    def get_queryset(self):
        qs = CaseSubmission.objects.select_related("case__course", "student", "reviewer")
        user = self.request.user
        if user.role == "student":
            return qs.filter(student=user)
        if is_admin(user) or user.role == "teacher":
            return qs.filter(case__in=visible_cases(user), student__in=visible_students(user))
        return qs.none()
    def perform_create(self, serializer):
        if CaseSubmission.objects.filter(case=serializer.validated_data["case"], student=self.request.user).exists():
            raise serializers.ValidationError("Javob allaqachon yuborilgan. Uni tahrirlang.")
        obj = serializer.save(student=self.request.user)
        audit(self.request.user, "case.submitted", obj)
    def perform_update(self, serializer):
        if serializer.instance.student_id != self.request.user.pk or serializer.instance.reviewed_at:
            raise PermissionDenied("Tekshirilgan javobni o‘zgartirib bo‘lmaydi.")
        serializer.save()
    @action(detail=True, methods=["post"])
    def grade(self, request, pk=None):
        obj = self.get_object()
        if not can_manage_course(request.user, obj.case.course):
            raise PermissionDenied()
        class GradeForm(serializers.Serializer):
            grade = serializers.IntegerField(min_value=0, max_value=100)
            feedback = serializers.CharField(max_length=10000)
        form = GradeForm(data=request.data)
        form.is_valid(raise_exception=True)
        obj.grade, obj.feedback = form.validated_data["grade"], form.validated_data["feedback"]
        obj.reviewer, obj.reviewed_at = request.user, timezone.now()
        obj.save()
        Notification.objects.update_or_create(dedup_key=f"case-grade:{obj.pk}", defaults={"user": obj.student, "title": "Keys javobingiz baholandi", "body": f"{obj.case.title}: {obj.grade}%", "url": "/intellect/cases"})
        audit(request.user, "case.graded", obj, {"grade": obj.grade})
        return Response(self.get_serializer(obj).data)
