import hashlib
import io
import threading
import uuid
from datetime import timedelta
from functools import lru_cache
from pathlib import Path
from PIL import Image, UnidentifiedImageError
from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from .audit import audit
from .models import ExamCameraConsent, ProctorEvidence, ProctoringEvent, ProctorEventReceipt
from .proctoring import existing_receipt

_infer_lock = threading.Lock()

class CameraModelUnavailable(APIException):
    status_code = 503
    default_detail = "Lokal kamera modeli tayyor emas. Oddiy testlar kameraga bog‘liq emas; administrator modelni tekshirsin."

def camera_model_status():
    from main_video.face_verification import _face_detection_model_path
    path = _face_detection_model_path()
    try:
        import cv2
        available = path.is_file() and hasattr(cv2, "FaceDetectorYN")
        if available:
            with _infer_lock:
                _detector(str(path), path.stat().st_mtime_ns)
    except Exception:
        available = False
    return {"available": available, "name": "YuNet — yuzlar soni", "capabilities": ["face_count"],
        "limitations": "Bu yuzlarni sanash modeli. Shaxsni, telefonni, ikkinchi monitorni yoki jonlilikni tasdiqlamaydi."}

@lru_cache(maxsize=2)
def _detector(path, modified):
    import cv2
    detector = cv2.FaceDetectorYN.create(path, "", (640, 480), 0.8, 0.3, 5000)
    with open(path, "rb") as file:
        digest = hashlib.sha256(file.read()).hexdigest()
    return detector, digest

def analyze_frame(upload):
    if upload.size <= 0 or upload.size > 1024 * 1024:
        raise ValidationError({"frame": "Kamera kadri 1 MB dan oshmasin."})
    try:
        image = Image.open(upload)
        if image.format not in ("JPEG", "PNG") or image.width * image.height > 1920 * 1080:
            raise ValueError("Unsupported image")
        image.load()
        image = image.convert("RGB")
        image.thumbnail((640, 480))
        output = io.BytesIO()
        # Re-encoding strips EXIF; the detector sees exactly the stored bytes.
        image.save(output, "JPEG", quality=80)
        content = output.getvalue()
    except (ValueError, OSError, UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise ValidationError({"frame": "JPEG/PNG kamera kadri noto‘g‘ri yoki haddan tashqari katta."}) from error
    from main_video.face_verification import _face_detection_model_path
    path = _face_detection_model_path()
    try:
        import cv2
        import numpy as np
        with _infer_lock:
            detector, digest = _detector(str(path), path.stat().st_mtime_ns)
            frame = cv2.imdecode(np.frombuffer(content, dtype=np.uint8), cv2.IMREAD_COLOR)
            detector.setInputSize((frame.shape[1], frame.shape[0]))
            _, faces = detector.detect(frame)
        scores = [round(float(face[-1]), 6) for face in faces] if faces is not None else []
    except Exception as error:
        raise CameraModelUnavailable() from error
    return {"face_count": len(scores), "confidence": min(scores) if scores else None,
        "face_confidences": scores, "model_version": f"{path.stem}:opencv-{cv2.__version__}:count-v1",
        "model_sha256": digest, "frame_sha256": hashlib.sha256(content).hexdigest(), "detection_threshold": 0.8}, content

def purge_evidence(item, reason, actor=None):
    if item.purged_at:
        return False
    if item.image:
        item.image.delete(save=False)
    item.image = ""
    item.purged_at, item.purge_reason = timezone.now(), reason
    item.save(update_fields=["image", "purged_at", "purge_reason"])
    audit(actor, "proctor.evidence_purged", item, reason=reason, event_id=item.event_id)
    return True

def purge_expired_evidence(limit=100):
    count = 0
    with transaction.atomic():
        items = list(ProctorEvidence.objects.select_for_update().filter(expires_at__lte=timezone.now(), purged_at=None).order_by("expires_at")[:limit])
        for item in items:
            count += purge_evidence(item, "retention_expired")
    return count


def purge_orphaned_frames():
    """Remove interrupted writes/deletions after a grace period for transactions."""
    storage = ProctorEvidence._meta.get_field("image").storage
    root = Path(storage.location).resolve()
    if not root.exists():
        return 0
    cutoff = (timezone.now() - timedelta(minutes=5)).timestamp()
    count, candidates = 0, []
    for path in root.glob("*/*.jpg"):
        # Only our exact UUID/UUID.jpg layout; never follow symlinks outside it.
        if path.is_symlink() or root not in path.resolve().parents or not path.is_file():
            continue
        try:
            evidence_id = uuid.UUID(path.stem)
            uuid.UUID(path.parent.name)
            if path.stat().st_mtime > cutoff:
                continue
        except (ValueError, FileNotFoundError):
            continue
        name = path.relative_to(root).as_posix()
        candidates.append((evidence_id, name))
    for offset in range(0, len(candidates), 500):
        batch = candidates[offset:offset + 500]
        retained = set(ProctorEvidence.objects.filter(pk__in=[item[0] for item in batch], purged_at=None).values_list("image", flat=True))
        for evidence_id, name in batch:
            if name not in retained:
                storage.delete(name)
                audit(None, "proctor.orphan_frame_purged", evidence_id=str(evidence_id))
                count += 1
    return count

def camera_consent_for(exam):
    consent = ExamCameraConsent.objects.filter(exam=exam, user=exam.user, revoked_at=None).first()
    if exam.mode != "controlled" or not exam.policy.get("camera_enabled") or not consent:
        raise PermissionDenied("Kamera faqat rozilik berilgan nazoratli testda ishlaydi.")
    return consent

def process_camera_frame(exam, data, upload):
    if exam.status != "active" or exam.deadline <= timezone.now():
        raise ValidationError("Yakunlangan testda kamera tekshiruvi bajarilmaydi.")
    consent = camera_consent_for(exam)
    previous = existing_receipt(exam, data["event_id"])
    if previous:
        if previous.source != "camera":
            raise ValidationError("Hodisa identifikatori kamera kadri uchun ishlatilmagan.")
        return {"event_record_id": previous.pk, "duplicate": True, **{k: previous.details.get(k) for k in ("face_count", "confidence", "model_version")}}
    result, content = analyze_frame(upload)
    count = result["face_count"]
    event_type = "camera_no_face" if count == 0 else "camera_multiple_faces" if count > 1 else "camera_check"
    now = timezone.now()
    event = ProctoringEvent.objects.create(exam=exam, user=exam.user, event_id=data["event_id"], event_type=event_type,
        source="camera", occurred_at=data.get("occurred_at"), last_received_at=now,
        details={**result, "provenance": "server_model_on_client_frame", "counted_warning": False,
                 "detail": "Kamera modeli kuzatuvi; inson tekshiruvi kerak."})
    ProctorEventReceipt.objects.create(client_event_id=data["event_id"], event=event)
    if count != 1 and exam.policy.get("store_camera_frames") and consent.frame_storage_consent:
        hours = min(168, max(1, int(exam.policy.get("evidence_retention_hours", 24))))
        evidence = ProctorEvidence.objects.create(event=event, expires_at=now + timedelta(hours=hours))
        evidence.image.save("frame.jpg", ContentFile(content), save=True)
        audit(exam.user, "proctor.evidence_saved", evidence, expires_at=evidence.expires_at.isoformat())
    consent.checks_count += 1
    consent.last_checked_at, consent.last_face_count, consent.model_version = now, count, result["model_version"]
    consent.save(update_fields=["checks_count", "last_checked_at", "last_face_count", "model_version"])
    return {**result, "event_record_id": event.pk if event else None, "saved_frame": bool(event and hasattr(event, "evidence")),
        "automatic_penalty": False}
