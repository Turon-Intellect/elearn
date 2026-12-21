from pathlib import Path
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils.http import content_disposition_header
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from intellect.jwt_backend import VersionedJWTAuthentication
from intellect.access import visible_courses
from .models import LessonResource
from .video_stream import build_video_stream_response, build_range_not_satisfiable_response

class MaterialDownloadAuthentication(VersionedJWTAuthentication):
    """Cookie authentication is confined to this read-only file endpoint."""
    def authenticate(self, request):
        if self.get_header(request) is not None or request.method not in {"GET", "HEAD"}:
            return super().authenticate(request)
        raw = request.COOKIES.get("elearn_media")
        if not raw:
            return None
        token = self.get_validated_token(raw)
        return self.get_user(token), token

def download_response(obj, request, inline=False):
    if not obj.file or not obj.file.storage.exists(obj.file.name):
        raise Http404("Material fayli topilmadi.")
    filename = obj.original_filename or Path(obj.file.name).name
    try:
        path = obj.file.path
    except (NotImplementedError, ValueError):
        response = FileResponse(obj.file.open("rb"), as_attachment=not inline, filename=filename, content_type="application/pdf" if inline else "application/octet-stream")
    else:
        try:
            response = build_video_stream_response(path, range_header=request.headers.get("Range"))
        except ValueError:
            response = build_range_not_satisfiable_response(obj.file.size)
        response["Content-Type"] = "application/pdf" if inline else "application/octet-stream"
        response["Content-Disposition"] = content_disposition_header(not inline, filename)
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store"
    return response

def readable_material(request, pk):
    from intellect.materials import can_read_material
    obj = get_object_or_404(LessonResource.objects.select_related("video__section__course", "publication"),
        pk=pk, video__section__course__in=visible_courses(request.user))
    if hasattr(obj, "publication"):
        allowed = can_read_material(request.user, obj)
    else:
        allowed = request.user.role in {"admin", "teacher", "student"} and obj.video.check_video_access(request.user)
    if not allowed:
        raise PermissionDenied("Bu material sizga ochilmagan.")
    return obj


@api_view(["GET", "HEAD"])
@authentication_classes([MaterialDownloadAuthentication])
@permission_classes([IsAuthenticated])
def material_file(request, pk):
    return download_response(readable_material(request, pk), request)


@api_view(["GET", "HEAD"])
@authentication_classes([MaterialDownloadAuthentication])
@permission_classes([IsAuthenticated])
def material_preview(request, pk):
    from rest_framework.response import Response
    from rest_framework.exceptions import ValidationError
    from .material_preview import build_document_preview, preview_format
    obj = readable_material(request, pk)
    kind = preview_format(obj)
    if not kind:
        raise ValidationError("Bu formatni ko‘rish uchun asl faylni yuklab oching.")
    if not obj.file.storage.exists(obj.file.name):
        raise Http404("Material fayli topilmadi.")
    if kind == "pdf":
        return download_response(obj, request, inline=True)
    try:
        page = int(request.query_params.get("page", 1))
        if not 1 <= page <= 500: raise ValueError()
    except (ValueError, TypeError) as error:
        raise ValidationError("Sahifa raqami noto‘g‘ri.") from error
    response = Response({"title": obj.title, **build_document_preview(obj, page)})
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response
