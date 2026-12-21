from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Users
from .permissions import IsAdmin
from rest_framework.permissions import IsAuthenticated
from .serializers import StudentHemisIdRecoverySerializer, StudentPasswordResetSerializer


def _filter_users_by_birth_proof(queryset, validated_data):
    student_id = validated_data.get("student_id")
    hemis_id = validated_data.get("hemis_id")
    birth_date = validated_data.get("birth_date")
    birth_day = validated_data.get("birth_day")

    if student_id is not None:
        queryset = queryset.filter(id=student_id)

    if hemis_id:
        queryset = queryset.filter(hemis_id=hemis_id)

    if birth_date is not None:
        return queryset.filter(birth_date=birth_date)

    if birth_day is not None:
        return queryset.filter(birth_date__day=birth_day)

    return queryset.none()


class StudentHemisIdRecoveryAPIView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, *args, **kwargs):
        serializer = StudentHemisIdRecoverySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        matches = _filter_users_by_birth_proof(
            Users.objects.filter(is_active=True).order_by("id"),
            serializer.validated_data,
        )

        if not matches.exists():
            return Response(
                {
                    "success": False,
                    "detail": "Tug'ilgan sana bo'yicha foydalanuvchi topilmadi.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if matches.count() > 1:
            return Response(
                {
                    "success": False,
                    "detail": "Bu tug'ilgan sana bo'yicha bir nechta foydalanuvchi topildi. Admin bilan bog'laning.",
                },
                status=status.HTTP_409_CONFLICT,
            )

        user = matches.first()
        return Response(
            {
                "success": True,
                "hemis_id": user.hemis_id,
                "role": user.role,
                "full_name": user.get_full_name().strip() or user.hemis_id,
            }
        )


class StudentVerificationAPIView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, *args, **kwargs):
        serializer = StudentHemisIdRecoverySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        student_id = serializer.validated_data.get("student_id")
        if student_id is None:
            return Response(
                {
                    "success": False,
                    "detail": "student_id kiritilishi kerak.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = _filter_users_by_birth_proof(
            Users.objects.filter(is_active=True, role="student"),
            serializer.validated_data,
        ).first()

        if not user:
            return Response(
                {
                    "success": False,
                    "verified": False,
                    "detail": "Tug'ilgan kun mos kelmadi.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "success": True,
                "verified": True,
                "detail": "Talaba muvaffaqiyatli tasdiqlandi.",
                "student_id": user.id,
                "hemis_id": user.hemis_id,
                "full_name": user.get_full_name().strip() or user.hemis_id,
                "role": user.role,
                "student": {
                    "id": user.id,
                    "student_id": user.id,
                    "hemis_id": user.hemis_id,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "third_name": user.third_name,
                    "full_name": user.get_full_name().strip() or user.hemis_id,
                },
            }
        )


class StudentPasswordResetAPIView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def post(self, request, *args, **kwargs):
        serializer = StudentPasswordResetSerializer(
            data=request.data,
            context={
                "request": request,
                "require_birth_date": True,
                "require_hemis_id": True,
            },
        )
        serializer.is_valid(raise_exception=True)

        user = _filter_users_by_birth_proof(
            Users.objects.filter(is_active=True),
            serializer.validated_data,
        ).first()

        if not user:
            return Response(
                {
                    "success": False,
                    "detail": "HEMIS ID va tug'ilgan sana mos kelmadi.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.save(user)
        from intellect.models import SecurityState
        from intellect.audit import audit
        state, _ = SecurityState.objects.get_or_create(user=user)
        state.session_version += 1
        state.save()
        audit(request.user, "password.admin_reset", user)
        return Response(
            {
                "success": True,
                "detail": "Parol muvaffaqiyatli yangilandi.",
                "hemis_id": user.hemis_id,
            }
        )
