"""One FaceID check per test entry, bound to the resulting test session."""

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from .models import FaceEnrollment, FaceVerificationLog, Users


TEST_RESOURCES = frozenset({"section_quiz", "category_quiz", "live_quiz"})


def requires_test_face(user, resource_type):
    return bool(
        resource_type in TEST_RESOURCES
        and getattr(settings, "FACE_ID_TESTS_ENABLED", True)
        and getattr(user, "is_authenticated", False)
    )


def test_face_payload(user, resource_type, resource_id):
    enrolled = FaceEnrollment.objects.filter(user=user, enabled=True).exclude(reference_image="").exists()
    return {
        "detail": "Testga kirishdan oldin FaceID orqali yuzingizni tasdiqlang." if enrolled else
                  "Testga kirish uchun profilingizda FaceID namuna rasmini kiriting.",
        "resource_type": resource_type,
        "resource_id": int(resource_id),
        "requires_face_verification": True,
        "is_face_verified": False,
        "face_enrollment_required": not enrolled,
    }


class TestFaceRequired(PermissionDenied):
    def __init__(self, user, resource_type, resource_id):
        payload = test_face_payload(user, resource_type, resource_id)
        super().__init__(payload["detail"])
        self.detail = payload


def available_test_face_entry(user, resource_type, resource_id, *, lock=False):
    from .face_verification import _face_verification_threshold

    enrollment_updated = (FaceEnrollment.objects.filter(user=user, enabled=True)
                          .exclude(reference_image="").values_list("updated_at", flat=True).first())
    if enrollment_updated is None:
        return None
    logs = FaceVerificationLog.objects.filter(user=user, resource_type=resource_type, resource_id=resource_id)
    if lock:
        logs = logs.select_for_update()
    latest = logs.order_by("-created_at", "-id").first()
    cutoff = max(timezone.now() - timedelta(minutes=5), enrollment_updated)
    if (latest and latest.is_match and latest.created_at >= cutoff
            and latest.expires_at and latest.expires_at > timezone.now()
            and latest.similarity_score >= _face_verification_threshold()
            and not (latest.details or {}).get("test_session")):
        return latest
    return None


@transaction.atomic
def consume_test_face_entry(user, resource_type, resource_id, session_key):
    if not requires_test_face(user, resource_type):
        return
    # Serialize starts for the same account so one successful check cannot
    # authorize two concurrent entries, including different API start routes.
    Users.objects.select_for_update().get(pk=user.pk)
    proof = available_test_face_entry(user, resource_type, resource_id, lock=True)
    if proof is None:
        raise TestFaceRequired(user, resource_type, resource_id)
    proof.details = {**(proof.details or {}), "test_session": str(session_key)}
    proof.save(update_fields=["details"])


def assert_test_face_session(user, resource_type, resource_id, session_key):
    if not requires_test_face(user, resource_type):
        return
    from .face_verification import _face_verification_threshold

    if not FaceVerificationLog.objects.filter(
        user=user, resource_type=resource_type, resource_id=resource_id, is_match=True,
        similarity_score__gte=_face_verification_threshold(), details__test_session=str(session_key),
    ).exists():
        raise TestFaceRequired(user, resource_type, resource_id)
