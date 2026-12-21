from pathlib import Path
from urllib.parse import urlsplit

from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from django.urls import reverse
from django.utils.text import get_valid_filename

from .models import LessonResource


def can_manage_lesson(user, video):
    return user.role == "admin" or (user.role == "teacher" and video.section.course.teacher.filter(pk=user.pk).exists())


class LessonResourceSerializer(serializers.ModelSerializer):
    file_name = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    file_size = serializers.SerializerMethodField()
    preview_url = serializers.SerializerMethodField()
    preview_format = serializers.SerializerMethodField()
    file = serializers.FileField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = LessonResource
        fields = ("id", "video", "kind", "title", "file", "lecture_text", "external_url", "original_filename", "file_name", "file_size", "download_url", "preview_url", "preview_format", "created_at")
        read_only_fields = ("created_at", "original_filename")

    def get_file_name(self, obj):
        return (obj.original_filename or Path(obj.file.name).name) if obj.file else None

    def get_file_size(self, obj):
        try:
            return obj.file.size if obj.file else None
        except (OSError, ValueError):
            return None

    def get_download_url(self, obj):
        if not obj.file or not obj.file.storage.exists(obj.file.name):
            return None
        url = reverse("material-file", kwargs={"pk": obj.pk})
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def get_preview_format(self, obj):
        from .material_preview import preview_format
        return preview_format(obj)

    def get_preview_url(self, obj):
        if not self.get_preview_format(obj) or not self.get_download_url(obj):
            return None
        url = reverse("material-preview", kwargs={"pk": obj.pk})
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def validate_external_url(self, value):
        if value:
            parsed = urlsplit(value)
            if parsed.scheme.lower() not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
                raise serializers.ValidationError("Havola http:// yoki https:// bilan boshlansin va login/parolni o‘z ichiga olmasin.")
        return value

    def validate(self, attrs):
        video = attrs.get("video", getattr(self.instance, "video", None))
        if video and not can_manage_lesson(self.context["request"].user, video):
            raise PermissionDenied("Bu dars materiallarini faqat kurs o‘qituvchisi yoki administrator o‘zgartira oladi.")
        kind = attrs.get("kind", getattr(self.instance, "kind", None))
        file = attrs.get("file", getattr(self.instance, "file", None))
        text = attrs.get("lecture_text", getattr(self.instance, "lecture_text", ""))
        external_url = attrs.get("external_url", getattr(self.instance, "external_url", ""))
        if not file and not external_url and not (kind == "lecture" and text.strip()):
            raise serializers.ValidationError("Fayl yoki havola kiriting; ma’ruza uchun matn kiritish ham mumkin.")
        if file and not getattr(file, "_committed", False) and hasattr(file, "size"):
            from intellect.material_policy import FORMATS, upload_limit
            from intellect.uploads import validate_upload
            if Path(file.name).suffix.lower() not in FORMATS.get(kind, ()):
                raise serializers.ValidationError({"file": "Bu turdagi material uchun fayl formati mos emas."})
            limit = upload_limit(kind)
            if file.size <= 0 or file.size > limit:
                raise serializers.ValidationError({"file": f"Fayl hajmi 1 baytdan {limit // (1024 * 1024)} MB gacha bo‘lsin."})
            filename = Path(file.name.replace("\\", "/")).name
            filename = "".join(char for char in filename if ord(char) >= 32 and ord(char) != 127)
            attrs["original_filename"] = get_valid_filename(filename)[:255]
            try:
                attrs["file"] = validate_upload(file, kind="software" if kind == "software" else "document")
            except serializers.ValidationError as error:
                raise serializers.ValidationError({"file": error.detail}) from error
        elif file and self.instance and kind != self.instance.kind:
            from intellect.material_policy import FORMATS, upload_limit
            if Path(file.name).suffix.lower() not in FORMATS.get(kind, ()) or (file.storage.exists(file.name) and file.size > upload_limit(kind)):
                raise serializers.ValidationError({"file": "Mavjud fayl yangi material turiga mos emas. Faylni almashtiring."})
        return attrs


class LessonResourceViewSet(viewsets.ModelViewSet):
    serializer_class = LessonResourceSerializer
    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser, JSONParser)
    queryset = LessonResource.objects.select_related("video__section__course")

    def get_queryset(self):
        queryset = super().get_queryset()
        video_id = self.request.query_params.get("video")
        if video_id:
            queryset = queryset.filter(video_id=video_id)
        return queryset

    def get_object(self):
        obj = super().get_object()
        if hasattr(obj, "publication") and self.request.method in ("GET", "HEAD", "OPTIONS"):
            from intellect.materials import can_read_material
            if not can_read_material(self.request.user, obj):
                raise PermissionDenied("Bu material auditoriyangizga tegishli emas.")
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            if not obj.video.check_video_access(self.request.user):
                raise PermissionDenied("Bu dars hali ochilmagan.")
        elif not can_manage_lesson(self.request.user, obj.video):
            raise PermissionDenied("Bu materialni o‘zgartirishga ruxsat yo‘q.")
        return obj

    def list(self, request, *args, **kwargs):
        from rest_framework.response import Response
        from intellect.materials import can_read_material
        items = [item for item in self.get_queryset() if item.video.check_video_access(request.user) and
                 (not hasattr(item, "publication") or can_read_material(request.user, item))]
        return Response(self.get_serializer(items, many=True).data)

    def perform_update(self, serializer):
        from core.admin_files import file_snapshot, release_replaced_files
        previous = file_snapshot(serializer.instance, "default")
        obj = serializer.save()
        release_replaced_files(obj, previous, "default")

    def perform_destroy(self, instance):
        from django.db import transaction
        from core.admin_files import delete_unreferenced_file
        storage, name = instance.file.storage, instance.file.name
        instance.delete()
        if name:
            transaction.on_commit(lambda: delete_unreferenced_file(storage, name, "default"))

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        obj = self.get_object()
        from .material_files import download_response
        return download_response(obj, request)
