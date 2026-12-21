from django.contrib.auth import authenticate
from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .face_verification import FaceVerificationError, _extract_face_feature, _open_image, requires_face_verification
from .models import FaceEnrollment


class FaceEnrollmentForm(serializers.Serializer):
    password = serializers.CharField(write_only=True)
    reference_image = serializers.ImageField()

    def validate_reference_image(self, value):
        if value.size > 8 * 1024 * 1024:
            raise serializers.ValidationError("Rasm hajmi 8 MB dan oshmasligi kerak.")
        try:
            _extract_face_feature(_open_image(value.read(), "Namuna"), "Namuna")
        except FaceVerificationError as exc:
            raise serializers.ValidationError(exc.message) from exc
        finally:
            value.seek(0)
        return value


class FaceEnrollmentAPIView(APIView):
    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get(self, request):
        enrollment = FaceEnrollment.objects.filter(user=request.user).first()
        return Response({
            "enrolled": bool(enrollment and enrollment.reference_image),
            "enabled": requires_face_verification(request.user),
        })

    def post(self, request):
        if not authenticate(request=request, hemis_id=request.user.hemis_id, password=request.data.get("password")):
            return Response({"detail": "Joriy parol noto‘g‘ri."}, status=400)
        serializer = FaceEnrollmentForm(data=request.data)
        serializer.is_valid(raise_exception=True)
        enrollment, _ = FaceEnrollment.objects.get_or_create(user=request.user)
        from core.admin_files import file_snapshot, release_replaced_files
        previous = file_snapshot(enrollment, "default")
        enrollment.reference_image = serializer.validated_data["reference_image"]
        enrollment.enabled = True
        enrollment.save()
        release_replaced_files(enrollment, previous, "default")
        return Response({"enrolled": True, "enabled": True, "detail": "Face ID uchun namuna rasmi saqlandi."})
