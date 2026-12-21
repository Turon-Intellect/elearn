import base64
import hashlib
import os
import threading
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin

import requests
from PIL import Image, ImageOps
from django.conf import settings
from django.core.cache import cache, caches
from django.db.utils import OperationalError, ProgrammingError
from django.utils import timezone

from .models import CategoryQuizAttempt, FaceVerificationLog, QuizResult, VideoProgress, FaceEnrollment


class FaceVerificationError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


try:
    _LANCZOS_RESAMPLING = Image.Resampling.LANCZOS
except AttributeError:
    _LANCZOS_RESAMPLING = getattr(Image, "LANCZOS", 1)


_FACE_DETECTOR = None
_FACE_RECOGNIZER = None
_FACE_CV2 = None
_FACE_NUMPY = None
_FACE_ENGINE_LOAD_LOCK = threading.Lock()
_FACE_ENGINE_INFER_LOCK = threading.Lock()
_FACE_MODEL_DOWNLOAD_LOCK = threading.Lock()

_DEFAULT_FACE_MODELS_DIR = Path(__file__).resolve().parent / "face_models"
_DEFAULT_DETECTION_MODEL_NAME = "face_detection_yunet_2023mar.onnx"
_DEFAULT_RECOGNITION_MODEL_NAME = "face_recognition_sface_2021dec.onnx"
_DEFAULT_DETECTION_MODEL_URL = (
    "https://huggingface.co/opencv/opencv_zoo/resolve/main/"
    "models/face_detection_yunet/face_detection_yunet_2023mar.onnx?download=true"
)
_DEFAULT_RECOGNITION_MODEL_URL = (
    "https://huggingface.co/opencv/opencv_zoo/resolve/main/"
    "models/face_recognition_sface/face_recognition_sface_2021dec.onnx?download=true"
)


def requires_face_verification(user, resource_type="login"):
    from .exam_face_access import requires_test_face
    if requires_test_face(user, resource_type):
        return True
    if not getattr(settings, "FACE_ID_LOGIN_ENABLED", False) or not getattr(user, "is_authenticated", False):
        return False
    if resource_type not in getattr(settings, "FACE_VERIFICATION_RESOURCES", {"login"}):
        return False
    return FaceEnrollment.objects.filter(user=user, enabled=True).exclude(reference_image="").exists()


def _face_verification_threshold():
    raw_threshold = getattr(settings, "FACE_VERIFICATION_COSINE_THRESHOLD", None)
    if raw_threshold is None:
        raw_threshold = getattr(settings, "FACE_VERIFICATION_MATCH_THRESHOLD", 70.0)
    raw_threshold = float(raw_threshold or 70.0)
    if raw_threshold <= 1.0:
        raw_threshold *= 100.0
    return round(max(0.0, min(100.0, raw_threshold)), 2)


def _face_verification_expiry_delta():
    minutes = int(getattr(settings, "FACE_VERIFICATION_EXPIRY_MINUTES", 240) or 240)
    return timedelta(minutes=max(minutes, 1))


def _face_verification_max_failures():
    return int(getattr(settings, "FACE_VERIFICATION_MAX_FAILURES", 3) or 3)


def _face_verification_blocking_enabled():
    return bool(getattr(settings, "FACE_VERIFICATION_BLOCK_ON_FAILURES", False))


def _allow_admin_universal_face():
    return bool(getattr(settings, "FACE_VERIFICATION_ALLOW_ADMIN_UNIVERSAL_FACE", False))


def _face_reference_cache_timeout():
    return int(getattr(settings, "FACE_VERIFICATION_REFERENCE_IMAGE_CACHE_SECONDS", 300) or 300)


def _face_verification_cache_timeout():
    return int(getattr(settings, "FACE_VERIFICATION_RESULT_CACHE_SECONDS", 3600) or 3600)


def _face_model_auto_download_enabled():
    return bool(getattr(settings, "FACE_VERIFICATION_AUTO_DOWNLOAD_MODELS", True))


def _face_models_dir():
    configured_dir = getattr(settings, "FACE_VERIFICATION_MODELS_DIR", None)
    if configured_dir:
        return Path(str(configured_dir))
    return _DEFAULT_FACE_MODELS_DIR


def _face_detection_model_path():
    configured_path = getattr(settings, "FACE_VERIFICATION_DETECTION_MODEL_PATH", None)
    if configured_path:
        return Path(str(configured_path))
    return _face_models_dir() / _DEFAULT_DETECTION_MODEL_NAME


def _face_recognition_model_path():
    configured_path = getattr(settings, "FACE_VERIFICATION_RECOGNITION_MODEL_PATH", None)
    if configured_path:
        return Path(str(configured_path))
    return _face_models_dir() / _DEFAULT_RECOGNITION_MODEL_NAME


def _face_detector_score_threshold():
    threshold = float(getattr(settings, "FACE_VERIFICATION_DETECTOR_SCORE_THRESHOLD", 0.8) or 0.8)
    return max(0.1, min(0.99, threshold))


def _face_detector_input_size():
    size = int(getattr(settings, "FACE_VERIFICATION_DETECTOR_INPUT_SIZE", 320) or 320)
    return max(160, size)


def _face_max_image_side():
    max_side = int(getattr(settings, "FACE_VERIFICATION_MAX_IMAGE_SIDE", 1600) or 1600)
    return max(320, max_side)


def _face_models_download_timeout():
    timeout = int(getattr(settings, "FACE_VERIFICATION_MODEL_DOWNLOAD_TIMEOUT_SECONDS", 120) or 120)
    return max(15, timeout)


def _current_day_bounds(now=None):
    current_time = timezone.localtime(now or timezone.now())
    day_start = current_time.replace(hour=0, minute=0, second=0, microsecond=0)
    next_day_start = day_start + timedelta(days=1)
    return day_start, next_day_start


def _daily_failure_count(user, now=None):
    day_start, next_day_start = _current_day_bounds(now=now)
    try:
        return FaceVerificationLog.objects.filter(
            user=user,
            is_match=False,
            created_at__gte=day_start,
            created_at__lt=next_day_start,
        ).count()
    except (ProgrammingError, OperationalError):
        return 0


def _today_blocked_until(now=None):
    _, next_day_start = _current_day_bounds(now=now)
    return next_day_start


def _face_block_detail():
    return "FaceID bugun 3 marta noto'g'ri yuborildi. Qayta urinish ertaga mumkin."


def _face_similarity_percent(similarity_score):
    if similarity_score is None:
        return None
    return round(float(similarity_score), 2)


def _face_required_percent(threshold):
    if threshold is None:
        return None
    return round(float(threshold), 2)


def _face_match_detail(*, is_match, similarity_score=None, threshold=None, temporarily_blocked=False):
    similarity_percent = _face_similarity_percent(similarity_score)
    required_percent = _face_required_percent(threshold)

    if is_match:
        if similarity_percent is None:
            return "FaceID tasdiqlandi."
        return f"FaceID tasdiqlandi. O'xshashlik: {similarity_percent:.2f}%."

    if temporarily_blocked:
        if similarity_percent is None or required_percent is None:
            return _face_block_detail()
        return (
            f"{_face_block_detail()} "
            f"O'xshashlik: {similarity_percent:.2f}%. Kerakli minimum: {required_percent:.2f}%."
        )

    if similarity_percent is None or required_percent is None:
        return "FaceID mos kelmadi. Bazadagi student rasmi bilan selfieni qayta tekshiring."

    return (
        "FaceID mos kelmadi. "
        f"O'xshashlik: {similarity_percent:.2f}%. "
        f"Kerakli minimum: {required_percent:.2f}%."
    )


def get_face_verification_block_status(user, now=None):
    max_failures = _face_verification_max_failures()
    if not requires_face_verification(user):
        return {
            "is_temporarily_blocked": False,
            "blocked_until": None,
            "daily_failure_count": 0,
            "remaining_attempts": max_failures,
        }

    current_time = now or timezone.now()
    if not _face_verification_blocking_enabled():
        return {
            "is_temporarily_blocked": False,
            "blocked_until": None,
            "daily_failure_count": 0,
            "remaining_attempts": None,
        }

    daily_failure_count = _daily_failure_count(user, now=current_time)
    is_temporarily_blocked = daily_failure_count >= max_failures
    return {
        "is_temporarily_blocked": is_temporarily_blocked,
        "blocked_until": _today_blocked_until(now=current_time) if is_temporarily_blocked else None,
        "daily_failure_count": daily_failure_count,
        "remaining_attempts": max(0, max_failures - daily_failure_count),
    }


def _decode_data_uri(value):
    raw_value = str(value or "").strip()
    if not raw_value.startswith("data:") or ";base64," not in raw_value:
        return None

    _, encoded = raw_value.split(";base64,", 1)
    try:
        return base64.b64decode(encoded)
    except Exception as exc:
        raise FaceVerificationError("Bazadagi student rasmi o'qilmadi.", status_code=400) from exc


def _face_cache_backend():
    try:
        return caches["live_quiz"]
    except Exception:
        return cache


def _cache_get(cache_key):
    backends = [_face_cache_backend(), cache]
    seen_backend_ids = set()
    for backend in backends:
        backend_id = id(backend)
        if backend_id in seen_backend_ids:
            continue
        seen_backend_ids.add(backend_id)
        try:
            value = backend.get(cache_key)
        except Exception:
            continue
        if value is not None:
            return value
    return None


def _cache_set(cache_key, value, timeout):
    backends = [_face_cache_backend(), cache]
    seen_backend_ids = set()
    for backend in backends:
        backend_id = id(backend)
        if backend_id in seen_backend_ids:
            continue
        seen_backend_ids.add(backend_id)
        try:
            backend.set(cache_key, value, timeout=timeout)
        except Exception:
            continue


def _cache_delete(cache_key):
    backends = [_face_cache_backend(), cache]
    seen_backend_ids = set()
    for backend in backends:
        backend_id = id(backend)
        if backend_id in seen_backend_ids:
            continue
        seen_backend_ids.add(backend_id)
        try:
            backend.delete(cache_key)
        except Exception:
            continue


def _face_cache_key(prefix, raw_value):
    digest = hashlib.md5(str(raw_value).encode("utf-8")).hexdigest()
    return f"face-verification:{prefix}:{digest}"


def _face_status_cache_key(user_id, resource_type, resource_id):
    return f"face-verification:status:{user_id}:{resource_type}:{resource_id}"


def _get_cached_face_status(user, resource_type, resource_id, now=None):
    cache_key = _face_status_cache_key(user.id, resource_type, int(resource_id))
    cached_value = _cache_get(cache_key)
    if not cached_value:
        return None

    expires_at = cached_value.get("expires_at")
    current_time = now or timezone.now()
    if not expires_at or expires_at <= current_time:
        _cache_delete(cache_key)
        return None
    return cached_value


def _store_cached_face_status(user, resource_type, resource_id, expires_at, similarity_score=None, threshold=None):
    if not expires_at:
        return

    timeout = max(
        60,
        int((expires_at - timezone.now()).total_seconds()),
        _face_verification_cache_timeout(),
    )
    cache_key = _face_status_cache_key(user.id, resource_type, int(resource_id))
    _cache_set(
        cache_key,
        {
            "expires_at": expires_at,
            "similarity_score": similarity_score,
            "threshold": threshold,
        },
        timeout=timeout,
    )


def _clear_cached_face_status(user, resource_type, resource_id):
    _cache_delete(_face_status_cache_key(user.id, resource_type, int(resource_id)))


def _normalize_reference_image_url(image_url, request=None):
    url = str(image_url or "").strip()
    if not url:
        raise FaceVerificationError("Studentning bazadagi rasmi topilmadi.", status_code=400)

    if request is not None and url.startswith("/"):
        return request.build_absolute_uri(url)
    if request is not None and not url.startswith(("http://", "https://")):
        return urljoin(f"{request.build_absolute_uri('/')}", url.lstrip("/"))
    return url


def _read_local_reference_image_bytes(image_value):
    if image_value is None:
        return None

    file_path = getattr(image_value, "path", None)
    if file_path and os.path.exists(file_path):
        try:
            with open(file_path, "rb") as file_handle:
                return file_handle.read()
        except Exception:
            pass

    file_name = str(image_value or "").strip()
    if file_name and not file_name.startswith(("http://", "https://", "data:", "/")):
        candidate_path = os.path.join(str(getattr(settings, "MEDIA_ROOT", "") or ""), file_name)
        if candidate_path and os.path.exists(candidate_path):
            try:
                with open(candidate_path, "rb") as file_handle:
                    return file_handle.read()
            except Exception:
                pass

    return None


def _download_reference_image_bytes(image_url, request=None):
    direct_data = _decode_data_uri(image_url)
    if direct_data:
        return direct_data

    local_data = _read_local_reference_image_bytes(image_url)
    if local_data:
        return local_data
    if getattr(settings, "DEMO_MODE", False):
        raise FaceVerificationError("Lokal namuna rasmi topilmadi. Administrator orqali yangilang.", status_code=400)

    url = _normalize_reference_image_url(image_url, request=request)
    cache_key = _face_cache_key("reference-image", url)
    cached_bytes = _cache_get(cache_key)
    if cached_bytes:
        return cached_bytes

    try:
        response = requests.get(url, timeout=15)
        response.raise_for_status()
    except Exception as exc:
        raise FaceVerificationError("Studentning bazadagi rasmini yuklab bo'lmadi.", status_code=502) from exc

    if not response.content:
        raise FaceVerificationError("Studentning bazadagi rasmi bo'sh qaytdi.", status_code=502)

    _cache_set(cache_key, response.content, timeout=_face_reference_cache_timeout())
    return response.content


def _read_uploaded_selfie_bytes(selfie_file=None, selfie_base64=None):
    if selfie_file is not None:
        try:
            selfie_file.seek(0)
        except Exception:
            pass
        data = selfie_file.read()
        try:
            selfie_file.seek(0)
        except Exception:
            pass
        if data:
            return data

    if selfie_base64:
        decoded = _decode_data_uri(selfie_base64)
        if decoded:
            return decoded
        try:
            return base64.b64decode(str(selfie_base64).strip())
        except Exception as exc:
            raise FaceVerificationError("Selfie base64 formati noto'g'ri.", status_code=400) from exc

    raise FaceVerificationError("Selfie rasmi yuborilishi kerak.", status_code=400)


def _open_image(image_bytes, label):
    try:
        image = Image.open(BytesIO(image_bytes))
        image.load()
        image = ImageOps.exif_transpose(image)
        return image.convert("RGB")
    except Exception as exc:
        raise FaceVerificationError(f"{label} rasm fayli noto'g'ri yoki buzilgan.", status_code=400) from exc


def _resize_for_face_detection(image):
    max_side = _face_max_image_side()
    width, height = image.size
    current_max_side = max(width, height)
    if current_max_side <= max_side:
        return image

    scale = max_side / float(current_max_side)
    resized_size = (
        max(1, int(width * scale)),
        max(1, int(height * scale)),
    )
    return image.resize(resized_size, _LANCZOS_RESAMPLING)


def _import_face_runtime():
    try:
        import cv2
    except Exception as exc:
        raise FaceVerificationError(
            "OpenCV face recognition kutubxonasi topilmadi. Container'ni rebuild qiling yoki opencv-python-headless o'rnating.",
            status_code=500,
        ) from exc

    try:
        import numpy as np
    except Exception as exc:
        raise FaceVerificationError(
            "NumPy topilmadi. Container'ni rebuild qiling yoki numpy o'rnating.",
            status_code=500,
        ) from exc

    if not hasattr(cv2, "FaceDetectorYN") or not hasattr(cv2, "FaceRecognizerSF"):
        raise FaceVerificationError(
            "OpenCV o'rnatilgan, lekin YuNet/SFace API mavjud emas. opencv-python-headless 4.10+ kerak.",
            status_code=500,
        )

    return cv2, np


def _download_face_model_if_missing(model_path, model_url, label):
    model_path = Path(model_path)
    if model_path.exists() and model_path.stat().st_size > 0:
        return model_path

    if not _face_model_auto_download_enabled():
        raise FaceVerificationError(
            f"{label} modeli topilmadi: {model_path}. Model faylini serverga qo'ying.",
            status_code=500,
        )

    model_path.parent.mkdir(parents=True, exist_ok=True)
    with _FACE_MODEL_DOWNLOAD_LOCK:
        if model_path.exists() and model_path.stat().st_size > 0:
            return model_path

        temp_path = model_path.with_suffix(model_path.suffix + ".download")
        try:
            with requests.get(model_url, stream=True, timeout=_face_models_download_timeout()) as response:
                response.raise_for_status()
                with open(temp_path, "wb") as file_handle:
                    for chunk in response.iter_content(chunk_size=1024 * 1024):
                        if chunk:
                            file_handle.write(chunk)
            if not temp_path.exists() or temp_path.stat().st_size <= 0:
                raise FaceVerificationError(
                    f"{label} modeli yuklandi, lekin fayl bo'sh chiqdi.",
                    status_code=500,
                )
            temp_path.replace(model_path)
        except FaceVerificationError:
            raise
        except Exception as exc:
            try:
                if temp_path.exists():
                    temp_path.unlink()
            except Exception:
                pass
            raise FaceVerificationError(
                f"{label} modelini yuklab bo'lmadi. Model faylini qo'lda serverga ko'chiring: {model_path}",
                status_code=500,
            ) from exc

    return model_path


def _get_face_engine():
    global _FACE_DETECTOR, _FACE_RECOGNIZER, _FACE_CV2, _FACE_NUMPY

    if _FACE_DETECTOR is not None and _FACE_RECOGNIZER is not None and _FACE_CV2 is not None and _FACE_NUMPY is not None:
        return _FACE_CV2, _FACE_NUMPY, _FACE_DETECTOR, _FACE_RECOGNIZER

    with _FACE_ENGINE_LOAD_LOCK:
        if _FACE_DETECTOR is not None and _FACE_RECOGNIZER is not None and _FACE_CV2 is not None and _FACE_NUMPY is not None:
            return _FACE_CV2, _FACE_NUMPY, _FACE_DETECTOR, _FACE_RECOGNIZER

        cv2, np = _import_face_runtime()
        detection_model_path = _download_face_model_if_missing(
            _face_detection_model_path(),
            _DEFAULT_DETECTION_MODEL_URL,
            "YuNet face detector",
        )
        recognition_model_path = _download_face_model_if_missing(
            _face_recognition_model_path(),
            _DEFAULT_RECOGNITION_MODEL_URL,
            "SFace recognizer",
        )

        _FACE_DETECTOR = cv2.FaceDetectorYN.create(
            str(detection_model_path),
            "",
            (_face_detector_input_size(), _face_detector_input_size()),
            _face_detector_score_threshold(),
            0.3,
            5000,
        )
        _FACE_RECOGNIZER = cv2.FaceRecognizerSF.create(str(recognition_model_path), "")
        _FACE_CV2 = cv2
        _FACE_NUMPY = np

    return _FACE_CV2, _FACE_NUMPY, _FACE_DETECTOR, _FACE_RECOGNIZER


def _pil_image_to_bgr(image):
    _, np, _, _ = _get_face_engine()
    prepared = _resize_for_face_detection(image)
    rgb_image = prepared.convert("RGB")
    rgb_array = np.asarray(rgb_image)
    return rgb_array[:, :, ::-1].copy()


def _face_area(face_row):
    return max(1.0, float(face_row[2]) * float(face_row[3]))


def _pick_primary_face(face_rows, label):
    if not face_rows:
        raise FaceVerificationError(f"{label} rasmida yuz topilmadi.", status_code=400)

    primary_face = face_rows[0]
    if len(face_rows) > 1:
        secondary_face = face_rows[1]
        if _face_area(secondary_face) >= _face_area(primary_face) * 0.35:
            raise FaceVerificationError(
                f"{label} rasmida faqat bitta aniq yuz bo'lishi kerak.",
                status_code=400,
            )
    return primary_face


def _extract_face_feature(image, label):
    cv2, _, detector, recognizer = _get_face_engine()
    bgr_image = _pil_image_to_bgr(image)

    with _FACE_ENGINE_INFER_LOCK:
        detector.setInputSize((bgr_image.shape[1], bgr_image.shape[0]))
        _, faces = detector.detect(bgr_image)
        if faces is None:
            face_rows = []
        else:
            face_rows = sorted(list(faces), key=_face_area, reverse=True)

        primary_face = _pick_primary_face(face_rows, label)
        aligned_face = recognizer.alignCrop(bgr_image, primary_face)
        feature = recognizer.feature(aligned_face).copy()

    return cv2, feature


def _compute_similarity_score(reference_image, selfie_image):
    cv2, reference_feature = _extract_face_feature(reference_image, "Bazadagi")
    _, selfie_feature = _extract_face_feature(selfie_image, "Selfie")

    _, _, _, recognizer = _get_face_engine()
    with _FACE_ENGINE_INFER_LOCK:
        cosine_similarity = float(
            recognizer.match(
                reference_feature,
                selfie_feature,
                cv2.FaceRecognizerSF_FR_COSINE,
            )
        )

    normalized_similarity = max(0.0, min(1.0, cosine_similarity))
    return round(normalized_similarity * 100.0, 2)


def _build_verified_status(block_status, expires_at):
    return {
        "requires_face_verification": True,
        "is_face_verified": True,
        "verified_until": expires_at,
        "is_temporarily_blocked": block_status["is_temporarily_blocked"],
        "blocked_until": block_status["blocked_until"],
        "daily_failure_count": block_status["daily_failure_count"],
        "remaining_attempts": block_status["remaining_attempts"],
    }


def _build_not_required_status():
    return {
        "requires_face_verification": False,
        "is_face_verified": True,
        "verified_until": None,
        "is_temporarily_blocked": False,
        "blocked_until": None,
        "daily_failure_count": 0,
        "remaining_attempts": _face_verification_max_failures(),
    }


def _build_unverified_status(block_status):
    return {
        "requires_face_verification": True,
        "is_face_verified": False,
        "verified_until": None,
        "is_temporarily_blocked": block_status["is_temporarily_blocked"],
        "blocked_until": block_status["blocked_until"],
        "daily_failure_count": block_status["daily_failure_count"],
        "remaining_attempts": block_status["remaining_attempts"],
    }


def _completed_video_resource_ids(user, resource_ids):
    if not resource_ids:
        return set()

    try:
        return set(
            VideoProgress.objects.filter(
                user=user,
                video_id__in=resource_ids,
                is_completed=True,
            ).values_list("video_id", flat=True)
        )
    except (ProgrammingError, OperationalError):
        return set()


def _attempted_section_quiz_resource_ids(user, resource_ids):
    if not resource_ids:
        return set()

    try:
        return set(
            QuizResult.objects.filter(
                user=user,
                quiz_id__in=resource_ids,
            ).values_list("quiz_id", flat=True)
        )
    except (ProgrammingError, OperationalError):
        return set()


def _attempted_category_quiz_resource_ids(user, resource_ids):
    if not resource_ids:
        return set()

    try:
        return set(
            CategoryQuizAttempt.objects.filter(
                user=user,
                quiz_id__in=resource_ids,
            ).values_list("quiz_id", flat=True)
        )
    except (ProgrammingError, OperationalError):
        return set()


def _face_verification_exempt_resource_ids(user, resource_type, resource_ids):
    normalized_resource_ids = [int(resource_id) for resource_id in resource_ids if resource_id is not None]
    if not normalized_resource_ids:
        return set()

    if resource_type == FaceVerificationLog.ResourceType.VIDEO:
        return _completed_video_resource_ids(user, normalized_resource_ids)
    return set()


def build_face_verification_status(user, resource_type, resource_id, now=None):
    required = requires_face_verification(user, resource_type)
    if not required:
        return _build_not_required_status()

    from .exam_face_access import requires_test_face, available_test_face_entry
    if requires_test_face(user, resource_type):
        block_status = get_face_verification_block_status(user, now=now)
        proof = available_test_face_entry(user, resource_type, resource_id)
        if proof and not block_status["is_temporarily_blocked"]:
            return _build_verified_status(block_status, proof.expires_at)
        return _build_unverified_status(block_status)

    exempt_resource_ids = _face_verification_exempt_resource_ids(user, resource_type, [int(resource_id)])
    if int(resource_id) in exempt_resource_ids:
        return _build_not_required_status()

    current_time = now or timezone.now()
    block_status = get_face_verification_block_status(user, now=current_time)

    cached_status = _get_cached_face_status(user, resource_type, resource_id, now=current_time)
    if cached_status and not block_status["is_temporarily_blocked"]:
        return _build_verified_status(block_status, cached_status["expires_at"])

    try:
        latest_log = (
            FaceVerificationLog.objects.filter(
                user=user,
                resource_type=resource_type,
                resource_id=resource_id,
            )
            .order_by("-created_at", "-id")
            .first()
        )
    except (ProgrammingError, OperationalError):
        latest_log = None

    if (
        latest_log
        and latest_log.is_match
        and latest_log.expires_at
        and latest_log.expires_at > current_time
        and not block_status["is_temporarily_blocked"]
    ):
        _store_cached_face_status(
            user,
            resource_type,
            resource_id,
            latest_log.expires_at,
            similarity_score=latest_log.similarity_score,
            threshold=latest_log.threshold,
        )
        return _build_verified_status(block_status, latest_log.expires_at)

    return _build_unverified_status(block_status)


def build_face_verification_status_map(user, resource_type, resource_ids, now=None):
    resource_ids = [int(resource_id) for resource_id in resource_ids if resource_id is not None]
    if not resource_ids:
        return {}

    from .exam_face_access import requires_test_face
    if requires_test_face(user, resource_type):
        return {resource_id: build_face_verification_status(user, resource_type, resource_id, now=now)
                for resource_id in resource_ids}

    required = requires_face_verification(user, resource_type)
    if not required:
        default_status = _build_not_required_status()
        return {resource_id: default_status.copy() for resource_id in resource_ids}

    exempt_resource_ids = _face_verification_exempt_resource_ids(user, resource_type, resource_ids)

    current_time = now or timezone.now()
    block_status = get_face_verification_block_status(user, now=current_time)
    statuses = {}
    unresolved_resource_ids = []

    for resource_id in resource_ids:
        if resource_id in exempt_resource_ids:
            statuses[resource_id] = _build_not_required_status()
            continue
        cached_status = _get_cached_face_status(user, resource_type, resource_id, now=current_time)
        if cached_status and not block_status["is_temporarily_blocked"]:
            statuses[resource_id] = _build_verified_status(block_status, cached_status["expires_at"])
        else:
            unresolved_resource_ids.append(resource_id)

    latest_logs_by_resource = {}
    if unresolved_resource_ids:
        try:
            log_queryset = (
                FaceVerificationLog.objects.filter(
                    user=user,
                    resource_type=resource_type,
                    resource_id__in=unresolved_resource_ids,
                )
                .only("resource_id", "is_match", "expires_at", "created_at", "id", "similarity_score", "threshold")
                .order_by("resource_id", "-created_at", "-id")
            )
            for log in log_queryset:
                latest_logs_by_resource.setdefault(log.resource_id, log)
        except (ProgrammingError, OperationalError):
            latest_logs_by_resource = {}

    for resource_id in unresolved_resource_ids:
        latest_log = latest_logs_by_resource.get(resource_id)
        if (
            latest_log
            and latest_log.is_match
            and latest_log.expires_at
            and latest_log.expires_at > current_time
            and not block_status["is_temporarily_blocked"]
        ):
            _store_cached_face_status(
                user,
                resource_type,
                resource_id,
                latest_log.expires_at,
                similarity_score=latest_log.similarity_score,
                threshold=latest_log.threshold,
            )
            statuses[resource_id] = _build_verified_status(block_status, latest_log.expires_at)
        else:
            statuses[resource_id] = _build_unverified_status(block_status)

    return statuses


def check_admin_universal_face(selfie_image, threshold, request=None):
    from .models import Users

    admin_users = (
        Users.objects.filter(role="admin")
        .exclude(image__isnull=True)
        .exclude(image="")
        .only("id", "image")
    )
    for admin in admin_users:
        try:
            admin_ref_bytes = _download_reference_image_bytes(admin.image, request=request)
            admin_ref_image = _open_image(admin_ref_bytes, "Admin bazadagi")
            admin_score = _compute_similarity_score(admin_ref_image, selfie_image)
            if admin_score >= threshold:
                return True, admin_score
        except Exception:
            continue
    return False, 0.0


def verify_user_face(*, user, resource_type, resource_id, selfie_file=None, selfie_base64=None, request=None):
    if resource_type not in {
        FaceVerificationLog.ResourceType.LOGIN,
        FaceVerificationLog.ResourceType.VIDEO,
        FaceVerificationLog.ResourceType.SECTION_QUIZ,
        FaceVerificationLog.ResourceType.CATEGORY_QUIZ,
        FaceVerificationLog.ResourceType.LIVE_QUIZ,
    }:
        raise FaceVerificationError("resource_type noto'g'ri.", status_code=400)

    if not requires_face_verification(user, resource_type):
        return {
            "verified": True,
            "requires_face_verification": False,
            "resource_type": resource_type,
            "resource_id": int(resource_id),
            "face_verification_expires_at": None,
            "similarity_score": None,
            "similarity_percent": None,
            "threshold": None,
            "required_similarity_percent": None,
            "failure_streak": 0,
            "daily_failure_count": 0,
            "remaining_attempts": _face_verification_max_failures(),
            "account_deactivated": False,
            "temporarily_blocked": False,
            "blocked_until": None,
            "detail": "Face verification bu foydalanuvchi uchun majburiy emas.",
        }

    resource_id = int(resource_id)
    exempt_resource_ids = _face_verification_exempt_resource_ids(user, resource_type, [resource_id])
    if resource_id in exempt_resource_ids:
        return {
            "verified": True,
            "requires_face_verification": False,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "face_verification_expires_at": None,
            "similarity_score": None,
            "similarity_percent": None,
            "threshold": None,
            "required_similarity_percent": None,
            "failure_streak": 0,
            "daily_failure_count": 0,
            "remaining_attempts": _face_verification_max_failures(),
            "account_deactivated": False,
            "temporarily_blocked": False,
            "blocked_until": None,
            "detail": "Bu resurs avval bajarilganligi sabab FaceID qayta talab qilinmaydi.",
        }

    current_time = timezone.now()
    block_status = get_face_verification_block_status(user, now=current_time)
    if block_status["is_temporarily_blocked"]:
        return {
            "verified": False,
            "requires_face_verification": True,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "face_verification_expires_at": None,
            "similarity_score": None,
            "similarity_percent": None,
            "threshold": _face_verification_threshold(),
            "required_similarity_percent": _face_required_percent(_face_verification_threshold()),
            "failure_streak": block_status["daily_failure_count"],
            "daily_failure_count": block_status["daily_failure_count"],
            "remaining_attempts": 0,
            "account_deactivated": False,
            "temporarily_blocked": True,
            "blocked_until": block_status["blocked_until"],
            "detail": _face_block_detail(),
        }

    enrollment = FaceEnrollment.objects.filter(user=user, enabled=True).exclude(reference_image="").first()
    if enrollment is None:
        raise FaceVerificationError("Testga kirish uchun profilingizda FaceID namuna rasmini kiriting.", status_code=400)
    reference_bytes = _download_reference_image_bytes(enrollment.reference_image, request=request)
    selfie_bytes = _read_uploaded_selfie_bytes(selfie_file=selfie_file, selfie_base64=selfie_base64)
    reference_image = _open_image(reference_bytes, "Bazadagi")
    selfie_image = _open_image(selfie_bytes, "Selfie")

    try:
        similarity_score = _compute_similarity_score(reference_image, selfie_image)
    except FaceVerificationError:
        raise
    except Exception as exc:
        raise FaceVerificationError(
            f"FaceID rasmni solishtirishda xatolik: {exc.__class__.__name__}: {exc}",
            status_code=400,
        ) from exc

    threshold = _face_verification_threshold()
    is_match = similarity_score >= threshold

    if not is_match and _allow_admin_universal_face():
        admin_match, admin_score = check_admin_universal_face(selfie_image, threshold, request=request)
        if admin_match:
            is_match = True
            similarity_score = admin_score

    max_failures = _face_verification_max_failures()
    blocking_enabled = _face_verification_blocking_enabled()
    daily_failure_count = block_status["daily_failure_count"]
    failure_streak = 0
    expires_at = None
    account_deactivated = False
    temporarily_blocked = False
    blocked_until = None
    if is_match:
        expires_at = current_time + _face_verification_expiry_delta()
        _store_cached_face_status(
            user,
            resource_type,
            resource_id,
            expires_at,
            similarity_score=similarity_score,
            threshold=threshold,
        )
    else:
        _clear_cached_face_status(user, resource_type, resource_id)
        if blocking_enabled:
            daily_failure_count += 1
            failure_streak = daily_failure_count
            temporarily_blocked = daily_failure_count >= max_failures
            blocked_until = _today_blocked_until(now=current_time) if temporarily_blocked else None
        else:
            daily_failure_count = 0
            failure_streak = 0

    log = None
    try:
        log = FaceVerificationLog.objects.create(
            user=user,
            resource_type=resource_type,
            resource_id=resource_id,
            is_match=is_match,
            similarity_score=similarity_score,
            threshold=threshold,
            failure_streak_after=failure_streak,
            expires_at=expires_at,
            deactivated_account=temporarily_blocked,
            details={
                "algorithm": "opencv_yunet_sface_v1",
                "metric": "cosine_similarity_percent",
                "temporarily_blocked": temporarily_blocked,
            },
        )
    except (ProgrammingError, OperationalError):
        log = None
    except Exception:
        log = None

    return {
        "verified": is_match,
        "requires_face_verification": True,
        "resource_type": resource_type,
        "resource_id": resource_id,
        "face_verification_expires_at": expires_at,
        "similarity_score": similarity_score,
        "similarity_percent": _face_similarity_percent(similarity_score),
        "threshold": threshold,
        "required_similarity_percent": _face_required_percent(threshold),
        "failure_streak": failure_streak,
        "daily_failure_count": daily_failure_count,
        "remaining_attempts": (
            max(0, max_failures - daily_failure_count)
            if _face_verification_blocking_enabled()
            else None
        ),
        "account_deactivated": account_deactivated,
        "temporarily_blocked": temporarily_blocked,
        "blocked_until": blocked_until,
        "detail": _face_match_detail(
            is_match=is_match,
            similarity_score=similarity_score,
            threshold=threshold,
            temporarily_blocked=temporarily_blocked,
        ),
        "log_id": log.id if log else None,
    }
