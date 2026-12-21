from django.http import HttpResponse
import re

from rest_framework.exceptions import ParseError, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from .group_certificate_report import build_group_certificate_report_docx
from .models import Group


def _to_int(value):
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _clean_group_lookup_value(raw_group_value):
    if raw_group_value in (None, ""):
        return None
    value = str(raw_group_value).strip()
    return value or None


def _extract_group_number(group_name):
    digit_chunks = re.findall(r"\d+", str(group_name or ""))
    if not digit_chunks:
        return None
    return str(int(digit_chunks[-1]))


def _resolve_group_by_public_number(raw_group_value):
    lookup_value = _clean_group_lookup_value(raw_group_value)
    if not lookup_value:
        return None

    exact_name_match = Group.objects.filter(name__iexact=lookup_value).first()
    if exact_name_match:
        return exact_name_match

    normalized_number = None
    if lookup_value.isdigit():
        normalized_number = str(int(lookup_value))

    if not normalized_number:
        return None

    starts_with_number_match = None
    extracted_number_match = None

    for group in Group.objects.only("id", "name").order_by("id"):
        normalized_name = (group.name or "").strip().lower()
        if normalized_name.startswith(f"{normalized_number}-") or normalized_name.startswith(f"{normalized_number} "):
            starts_with_number_match = group
            break

        if extracted_number_match is None and _extract_group_number(group.name) == normalized_number:
            extracted_number_match = group

    return starts_with_number_match or extracted_number_match


class GroupCertificateWordAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role not in ("teacher", "admin"):
            raise PermissionDenied("Faqat teacher/admin uchun.")

        raw_group_value = request.query_params.get("group_id")
        if raw_group_value in (None, ""):
            raw_group_value = request.query_params.get("group")

        if not _clean_group_lookup_value(raw_group_value):
            raise ParseError("group_id yoki group yuborilishi kerak.")

        days = _to_int(request.query_params.get("days")) or 45
        if days <= 0:
            raise ParseError("days musbat butun son bo'lishi kerak.")

        group = _resolve_group_by_public_number(raw_group_value)
        if not group:
            raise ParseError("Bunday group topilmadi.")
        from intellect.access import visible_groups
        if not visible_groups(request.user).filter(pk=group.pk).exists():
            raise PermissionDenied("Guruh vakolatingizga kirmaydi.")

        report = build_group_certificate_report_docx(
            group=group,
            request=request,
            window_days=days,
        )
        response = HttpResponse(
            report["content"],
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        response["Content-Disposition"] = f'attachment; filename="{report["file_name"]}"'
        return response
