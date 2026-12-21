"""Public student cards and HEMIS ID lookup for the login screen."""

from django.db.models import Q
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle

from .account_recovery_views import StudentVerificationAPIView
from .models import Users
from .serializers import StudentPublicSerializer


class StudentLookupRate(AnonRateThrottle):
    scope = "public_student_lookup"
    rate = "60/min"


class StudentBirthVerificationRate(AnonRateThrottle):
    scope = "public_student_birth_verification"
    rate = "5/min"


class PublicStudentListAPIView(ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [StudentLookupRate]
    serializer_class = StudentPublicSerializer

    def get_queryset(self):
        params = self.request.query_params
        search = (params.get("search") or "").strip()
        group = (params.get("group") or "").strip()
        kurs = (params.get("kurs") or "").strip()
        queryset = Users.objects.filter(role="student", is_active=True).select_related("group")

        if len(search) < 2 and not group and not kurs:
            return queryset.none()
        if search:
            queryset = queryset.filter(
                Q(first_name__icontains=search) | Q(last_name__icontains=search)
            )
        if group:
            queryset = queryset.filter(group__name__icontains=group)
        if kurs:
            course_number = kurs.removesuffix("-kurs").strip()
            queryset = queryset.filter(kurs__in=[course_number, f"{course_number}-kurs"])
        return queryset.order_by("first_name", "last_name", "id")


class PublicStudentVerificationAPIView(StudentVerificationAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [StudentBirthVerificationRate]
