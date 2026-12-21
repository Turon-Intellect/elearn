from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import visible_courses
from .audit import audit
from .models import Notification, StudyPlan, StudyTask


class IntellectPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 100


class PlanSerializer(serializers.ModelSerializer):
    task_count = serializers.IntegerField(read_only=True)
    completed_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = StudyPlan
        fields = ("id", "title", "period", "starts_on", "ends_on", "course", "created_at", "task_count", "completed_count")
        read_only_fields = ("created_at",)

    def validate(self, attrs):
        start = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        end = attrs.get("ends_on", getattr(self.instance, "ends_on", None))
        period = attrs.get("period", getattr(self.instance, "period", None))
        if start and end:
            days = 0 if period == "daily" else 6
            if (end - start).days != days:
                raise serializers.ValidationError("Kunlik reja 1 kun, haftalik reja 7 kun bo‘lishi kerak.")
        course = attrs.get("course")
        if course and not visible_courses(self.context["request"].user).filter(pk=course.pk).exists():
            raise serializers.ValidationError({"course": "Kurs sizga biriktirilmagan."})
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    completed = serializers.BooleanField(write_only=True, required=False)
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = StudyTask
        fields = ("id", "plan", "title", "description", "starts_at", "ends_at", "priority", "course", "completed", "completed_at", "is_overdue")
        read_only_fields = ("completed_at",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.context.get("request"):
            self.fields["plan"].queryset = StudyPlan.objects.filter(owner=self.context["request"].user)

    def get_is_overdue(self, obj):
        return obj.completed_at is None and obj.ends_at < timezone.now()

    def validate(self, attrs):
        plan = attrs.get("plan", getattr(self.instance, "plan", None))
        start = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        end = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if start and end and start >= end:
            raise serializers.ValidationError("Tugash vaqti boshlanish vaqtidan keyin bo‘lsin.")
        if plan and start and end and (timezone.localtime(start).date() < plan.starts_on or timezone.localtime(end).date() > plan.ends_on):
            raise serializers.ValidationError("Vazifa vaqti reja sanalari ichida bo‘lishi kerak.")
        course = attrs.get("course")
        if course and not visible_courses(self.context["request"].user).filter(pk=course.pk).exists():
            raise serializers.ValidationError({"course": "Kurs sizga biriktirilmagan."})
        return attrs

    def create(self, validated_data):
        completed = validated_data.pop("completed", False)
        return StudyTask.objects.create(**validated_data, completed_at=timezone.now() if completed else None)

    def update(self, instance, validated_data):
        completed = validated_data.pop("completed", None)
        if completed is not None:
            validated_data["completed_at"] = timezone.now() if completed else None
        return super().update(instance, validated_data)


def refresh_deadline_notifications(user):
    now = timezone.now()
    for task in StudyTask.objects.filter(plan__owner=user, completed_at=None, ends_at__lte=now + timedelta(days=1)).select_related("plan"):
        key = f"task:{task.pk}:{task.ends_at.isoformat()}"
        late = task.ends_at < now
        Notification.objects.get_or_create(dedup_key=key, defaults={
            "user": user, "kind": "deadline", "title": "Vazifa kechikdi" if late else "Vazifa muddati yaqinlashmoqda",
            "body": task.title, "url": f"/intellect/plans?plan={task.plan_id}",
        })


class OwnPlanViewSet(viewsets.ModelViewSet):
    serializer_class = PlanSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination

    def get_queryset(self):
        queryset = StudyPlan.objects.filter(owner=self.request.user).annotate(
            task_count=Count("tasks"), completed_count=Count("tasks", filter=Q(tasks__completed_at__isnull=False)))
        if self.request.query_params.get("course"):
            queryset = queryset.filter(course_id=self.request.query_params["course"])
        return queryset

    def perform_create(self, serializer):
        if self.request.user.role != "student":
            raise PermissionDenied("Shaxsiy o‘quv reja kursant uchun.")
        obj = serializer.save(owner=self.request.user)
        audit(self.request.user, "study_plan.created", obj)

    def perform_update(self, serializer):
        obj = serializer.save()
        audit(self.request.user, "study_plan.updated", obj)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        tasks = StudyTask.objects.filter(plan__owner=request.user)
        weekly = tasks.filter(starts_at__date__gte=monday, starts_at__date__lte=monday + timedelta(days=6))
        total = weekly.count()
        completed = weekly.filter(completed_at__isnull=False).count()
        refresh_deadline_notifications(request.user)
        return Response({
            "week_start": monday, "week_end": monday + timedelta(days=6), "total": total, "completed": completed,
            "completion_percent": round(completed * 100 / total, 2) if total else 0,
            "overdue": tasks.filter(completed_at=None, ends_at__lt=timezone.now()).count(),
            "formula": "Shu haftada boshlanadigan bajarilgan vazifalar / jami vazifalar × 100",
        })


class OwnTaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination

    def get_queryset(self):
        queryset = StudyTask.objects.filter(plan__owner=self.request.user).select_related("plan")
        if self.request.query_params.get("plan"):
            queryset = queryset.filter(plan_id=self.request.query_params["plan"])
        if self.request.query_params.get("overdue") == "1":
            queryset = queryset.filter(completed_at=None, ends_at__lt=timezone.now())
        return queryset

    def perform_update(self, serializer):
        obj = serializer.save()
        if obj.completed_at:
            Notification.objects.filter(user=self.request.user, dedup_key__startswith=f"task:{obj.pk}:").update(read_at=timezone.now())


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "body", "kind", "url", "read_at", "created_at")
        read_only_fields = fields


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        obj = self.get_object()
        obj.read_at = timezone.now()
        obj.save(update_fields=["read_at"])
        return Response(self.get_serializer(obj).data)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(read_at=None).update(read_at=timezone.now())
        return Response({"success": True})
