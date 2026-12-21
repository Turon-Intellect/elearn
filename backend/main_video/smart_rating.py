from urllib.parse import urljoin

import requests
from django.conf import settings


SMART_RATING_DEFAULT_URL = "http://smart.akd.uz/api/insertMonitoringData"


def _build_video_file_url(video, request=None):
    if not getattr(video, "video_file", None):
        return ""

    try:
        file_url = video.video_file.url
    except Exception:
        return ""

    if request is not None:
        return request.build_absolute_uri(file_url)

    media_base_url = getattr(settings, "SMART_RATING_MEDIA_BASE_URL", "") or ""
    if media_base_url:
        return urljoin(f"{media_base_url.rstrip('/')}/", file_url.lstrip("/"))

    return file_url


def _resolve_teacher(video, actor=None):
    if getattr(actor, "role", None) == "teacher":
        return actor

    return video.section.course.teacher.order_by("id").first()


def _build_payload(video, teacher, request=None):
    file_url = _build_video_file_url(video, request=request)
    is_english = video.language == video.LanguageChoices.ENGLISH
    language_label = video.get_language_display()

    return {
        "user_id": teacher.id,
        "ball": 10 if is_english else 5,
        "tur_id": 2 if is_english else 1,
        "havola": file_url,
        "fayl": file_url,
        "kriteriya_id": 9,
        "uy_id": 4,
        "status": 1,
        "route": f"video-yuklandi-{video.language}-tilida",
        "comment": f'"{video.title}" video {language_label} tilida yuklandi',
    }


def send_video_upload_score(video, request=None, actor=None):
    if getattr(settings, "DEMO_MODE", False):
        return {"success": True, "skipped": True, "message": "Lokal demo: video loyiha ichida saqlandi."}
    teacher = _resolve_teacher(video, actor=actor)
    if teacher is None:
        return {
            "success": False,
            "skipped": True,
            "message": "Video uchun teacher topilmadi, ball yuborilmadi.",
        }

    payload = _build_payload(video, teacher, request=request)

    try:
        response = requests.post(
            getattr(settings, "SMART_RATING_API_URL", SMART_RATING_DEFAULT_URL),
            data=payload,
            timeout=getattr(settings, "SMART_RATING_TIMEOUT", 30),
        )
    except requests.RequestException as exc:
        return {
            "success": False,
            "skipped": False,
            "message": str(exc),
            "teacher_id": teacher.id,
            "payload": payload,
        }

    if response.ok:
        return {
            "success": True,
            "skipped": False,
            "teacher_id": teacher.id,
            "payload": payload,
            "status_code": response.status_code,
        }

    return {
        "success": False,
        "skipped": False,
        "teacher_id": teacher.id,
        "payload": payload,
        "status_code": response.status_code,
        "message": response.text[:500],
    }
