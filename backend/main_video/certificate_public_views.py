import mimetypes

from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import certificate_services
from .serializers import CertificatePublicSerializer
from .models import Certificate


def has_uploaded_certificate_file(certificate):
    helper = getattr(certificate_services, "has_uploaded_certificate_file", None)
    if callable(helper):
        return helper(certificate)

    generated_helper = getattr(certificate_services, "is_generated_certificate_file", None)
    file_field = getattr(certificate, "pdf", None)
    file_name = str(getattr(file_field, "name", "") or "").strip()
    if not file_name:
        return False
    if callable(generated_helper):
        return not generated_helper(certificate)
    return True


def certificate_public_file_view(request, public_token):
    certificate = get_object_or_404(Certificate, public_token=public_token)
    if not has_uploaded_certificate_file(certificate):
        raise Http404("Certificate fayli topilmadi")

    file_name = str(getattr(certificate.pdf, "name", "") or "")
    content_type, _encoding = mimetypes.guess_type(file_name)
    if not content_type:
        content_type = "application/octet-stream"
    return FileResponse(certificate.pdf.open("rb"), content_type=content_type)


@api_view(["GET"])
@permission_classes([AllowAny])
def certificate_public_view(request, public_token):
    certificate = get_object_or_404(Certificate, public_token=public_token)
    serializer = CertificatePublicSerializer(certificate, context={"request": request})
    return Response(serializer.data)
