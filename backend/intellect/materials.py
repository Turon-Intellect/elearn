from django.db import transaction
from django.db.models import Q
from django.urls import reverse
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from main_video.lesson_resources import LessonResourceSerializer
from main_video.models import Course, Group, LessonResource, Users
from .access import can_manage_course, can_view_course, course_students, is_admin, target_matches, visible_courses, visible_groups, visible_students
from .audit import audit
from .models import CourseAudience, MaterialPublication, Notification
from .planning import IntellectPagination


def validate_audience(actor, course, groups, students):
    audience = CourseAudience.objects.filter(course=course).first()
    allowed_groups = set(audience.groups.values_list("id", flat=True)) if audience else set()
    if not is_admin(actor):
        allowed_groups &= set(visible_groups(actor).values_list("id", flat=True))
    if {group.pk for group in groups} - allowed_groups:
        raise serializers.ValidationError({"group_ids": "Bu guruh kursga yoki sizga biriktirilmagan."})
    allowed_students = course_students(course)
    if not is_admin(actor):
        allowed_students = allowed_students.filter(pk__in=visible_students(actor).values("id"))
    if {student.pk for student in students} - set(allowed_students.values_list("id", flat=True)):
        raise serializers.ValidationError({"student_ids": "Kursant kursga yoki sizga biriktirilmagan."})


def can_read_material(user, resource):
    course = resource.video.section.course
    if can_manage_course(user, course):
        return True
    publication = getattr(resource, "publication", None)
    return bool(user.role == "student" and publication and publication.status == "published" and
                can_view_course(user, course) and target_matches(user, publication) and resource.video.check_video_access(user))


def scoped_materials(user):
    queryset = LessonResource.objects.select_related("video__section__course", "publication__author").prefetch_related("publication__groups", "publication__students")
    if is_admin(user):
        return queryset
    if user.role == "teacher":
        return queryset.filter(video__section__course__in=visible_courses(user))
    if user.role != "student":
        return queryset.none()
    target = Q(publication__groups__isnull=True, publication__students__isnull=True) | Q(publication__students=user)
    if user.group_id:
        target |= Q(publication__groups=user.group_id)
    queryset = queryset.filter(video__section__course__in=visible_courses(user), publication__status="published").filter(target).distinct()
    return queryset.filter(pk__in=[item.pk for item in queryset if item.video.check_video_access(user)])


def notify_publication(resource):
    publication = resource.publication
    if publication.status != "published":
        return
    recipients = course_students(resource.video.section.course)
    if publication.groups.exists() or publication.students.exists():
        recipients = recipients.filter(Q(group__in=publication.groups.all()) | Q(pk__in=publication.students.all())).distinct()
    Notification.objects.bulk_create([
        Notification(user=student, title="Yangi o‘quv materiali", body=resource.title, kind="material",
                     url=f"/intellect/materials?material={resource.pk}", dedup_key=f"material:{resource.pk}:{student.pk}")
        for student in recipients
    ], ignore_conflicts=True)


class MaterialSerializer(LessonResourceSerializer):
    status = serializers.ChoiceField(choices=["draft", "published"], required=False)
    description = serializers.CharField(required=False, allow_blank=True, max_length=20000)
    group_ids = serializers.PrimaryKeyRelatedField(queryset=Group.objects.all(), many=True, write_only=True, required=False)
    student_ids = serializers.PrimaryKeyRelatedField(queryset=Users.objects.filter(role="student"), many=True, write_only=True, required=False)
    audience = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    course = serializers.IntegerField(source="video.section.course_id", read_only=True)
    course_title = serializers.CharField(source="video.section.course.title", read_only=True)
    lesson_title = serializers.CharField(source="video.title", read_only=True)
    published_at = serializers.DateTimeField(source="publication.published_at", read_only=True)

    class Meta(LessonResourceSerializer.Meta):
        fields = LessonResourceSerializer.Meta.fields + ("status", "description", "group_ids", "student_ids", "audience", "author_name", "course", "course_title", "lesson_title", "published_at")

    def get_download_url(self, obj):
        if not obj.file or not obj.file.storage.exists(obj.file.name):
            return None
        path = reverse("material-file", kwargs={"pk": obj.pk})
        return self.context["request"].build_absolute_uri(path)

    def get_author_name(self, obj):
        publication = getattr(obj, "publication", None)
        author = publication.author if publication else None
        return author.get_full_name().strip() or author.username if author else ""

    def get_audience(self, obj):
        publication = getattr(obj, "publication", None)
        if not publication:
            return {"groups": [], "students": []}
        return {"groups": list(publication.groups.values_list("id", flat=True)), "students": list(publication.students.values_list("id", flat=True))}

    def to_representation(self, instance):
        data = super().to_representation(instance)
        publication = getattr(instance, "publication", None)
        data["status"] = publication.status if publication else "draft"
        data["description"] = publication.description if publication else ""
        return data

    def validate(self, attrs):
        publication_fields = {key: attrs.pop(key) for key in ("status", "description", "group_ids", "student_ids") if key in attrs}
        attrs = super().validate(attrs)
        video = attrs.get("video", getattr(self.instance, "video", None))
        if video:
            validate_audience(self.context["request"].user, video.section.course,
                              publication_fields.get("group_ids", list(self.instance.publication.groups.all()) if self.instance and hasattr(self.instance, "publication") else []),
                              publication_fields.get("student_ids", list(self.instance.publication.students.all()) if self.instance and hasattr(self.instance, "publication") else []))
        attrs["_publication"] = publication_fields
        return attrs

    def _publish(self, obj, values):
        publication, created = MaterialPublication.objects.get_or_create(resource=obj, defaults={"author": self.context["request"].user})
        publication.status = values.get("status", publication.status if not created else "published")
        publication.description = values.get("description", publication.description)
        if publication.status == "published" and not publication.published_at:
            publication.published_at = timezone.now()
        publication.save()
        for key, relation in (("group_ids", "groups"), ("student_ids", "students")):
            if key in values:
                getattr(publication, relation).set(values[key])
        notify_publication(obj)
        return obj

    @transaction.atomic
    def create(self, validated_data):
        publication = validated_data.pop("_publication")
        obj = super().create(validated_data)
        self._publish(obj, publication)
        audit(self.context["request"].user, "material.created", obj, status=obj.publication.status)
        return obj

    @transaction.atomic
    def update(self, instance, validated_data):
        from core.admin_files import file_snapshot, release_replaced_files
        previous = file_snapshot(instance, "default")
        publication = validated_data.pop("_publication")
        obj = super().update(instance, validated_data)
        self._publish(obj, publication)
        release_replaced_files(obj, previous, "default")
        audit(self.context["request"].user, "material.updated", obj)
        return obj


class MaterialViewSet(viewsets.ModelViewSet):
    serializer_class = MaterialSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    @action(detail=False, methods=["get"], url_path="upload-policy")
    def upload_policy(self, request):
        from .material_policy import upload_policy
        return Response(upload_policy())

    def get_queryset(self):
        queryset = scoped_materials(self.request.user)
        for key, field in (("course", "video__section__course_id"), ("video", "video_id"), ("kind", "kind"), ("status", "publication__status")):
            if self.request.query_params.get(key):
                queryset = queryset.filter(**{field: self.request.query_params[key]})
        if self.request.query_params.get("search"):
            queryset = queryset.filter(title__icontains=self.request.query_params["search"][:200])
        return queryset

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in {"GET", "HEAD", "OPTIONS"} and request.user.role not in {"teacher", "admin"} and not request.user.is_superuser:
            raise PermissionDenied("Materiallarni faqat o‘qituvchi yoki administrator boshqaradi.")

    def perform_destroy(self, instance):
        from core.admin_files import delete_unreferenced_file
        storage, name = instance.file.storage, instance.file.name
        audit(self.request.user, "material.deleted", instance)
        instance.delete()
        if name:
            transaction.on_commit(lambda: delete_unreferenced_file(storage, name, "default"))

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        obj = self.get_object()
        if not can_read_material(request.user, obj):
            raise PermissionDenied("Bu material sizga ochilmagan.")
        from main_video.material_files import download_response
        return download_response(obj, request)


class AudienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourseAudience
        fields = ("id", "course", "groups", "students", "security_policy")

    def validate_security_policy(self, value):
        from .proctor_policy import validate_proctor_policy
        return validate_proctor_policy(value)


class AudienceViewSet(viewsets.ModelViewSet):
    serializer_class = AudienceSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = IntellectPagination
    queryset = CourseAudience.objects.select_related("course").prefetch_related("groups", "students")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.query_params.get("course"):
            if not self.request.query_params["course"].isdigit():
                raise serializers.ValidationError("Kurs ID noto‘g‘ri.")
            queryset = queryset.filter(course_id=self.request.query_params["course"])
        return queryset

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not is_admin(request.user):
            raise PermissionDenied("Kurs va guruhlarni administrator biriktiradi.")

    def perform_update(self, serializer):
        obj = serializer.save()
        audit(self.request.user, "course_audience.updated", obj)
