"""Review context and evidence provenance. Signals never establish guilt."""
import uuid
from datetime import timedelta
from django.db import transaction
from django.db.models import Q, Exists, OuterRef
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from main_video.models import CategoryQuiz, Quiz, QuizResult, CategoryQuizAttempt, SectionProgress, CourseProgress
from .access import is_admin, visible_courses, visible_students
from .audit import audit
from .models import ExamSession, ProctoringEvent, ProctorEventReceipt, CourseAudience

EVENT_LABELS = {
    "visibility_hidden": "Test sahifasi ko‘rinmas holatga o‘tdi", "window_blur": "Test oynasi fokusini yo‘qotdi",
    "fullscreen_exit": "To‘liq ekran rejimidan chiqildi", "pointer_leave": "Kursor test oynasidan chiqdi",
    "screenshot_shortcut": "Skrinshot tugmasi bosilgani haqida xabar", "clipboard": "Nusxalash tugmasi bosilgani haqida xabar",
    "context_menu": "Kontekst menyusini ochishga urinish", "started": "Nazorat boshlandi", "resumed": "Test davom ettirildi",
    "camera_no_face": "Model kadrda yuz topmadi", "camera_multiple_faces": "Model bir nechta yuz aniqladi",
    "camera_check": "Kamera modeli tekshiruvi", "camera_unavailable": "Brauzer kameradan foydalanish uzilganini bildirdi",
    "camera_consent_revoked": "Foydalanuvchi kamera roziligini qaytarib oldi",
}
INCIDENTS = set(EVENT_LABELS) - {"started", "resumed", "camera_check"}
ALIASES = {"tab_hidden": "visibility_hidden", "focus_lost": "window_blur", "clipboard_shortcut": "clipboard", "copy_attempt": "clipboard"}
DECISION_LABELS = {"pending": "Tekshirilmagan", "confirmed": "Qoidabuzarlik tasdiqlandi", "not_confirmed": "Qoidabuzarlik tasdiqlanmadi", "cleared": "Qoidabuzarlik tasdiqlanmadi", "needs_attention": "Qo‘shimcha tekshiruv kerak"}
SOURCE_LABELS = {"browser": "Brauzer xabari", "camera": "Lokal kamera modeli", "server": "Server qaydi", "simulation": "Demo simulyatsiya"}
LIMITATIONS = "Brauzer operatsion tizim skrinshotini, ikkinchi monitorni yoki boshqa dasturlardan foydalanishni ishonchli aniqlay olmaydi. Brauzer xabari yoki AI taxmini mustaqil tasdiqlangan qoidabuzarlik emas."

def reviewer_exams(user):
    qs = ExamSession.objects.select_related("user__group", "course")
    if is_admin(user):
        return qs
    if getattr(user, "role", None) == "teacher":
        assigned = CourseAudience.objects.filter(course_id=OuterRef("course_id")).filter(
            Q(groups__id=OuterRef("user__group_id")) | Q(students__id=OuterRef("user_id")))
        return qs.filter(user__in=visible_students(user)).annotate(_proctor_assigned=Exists(assigned)).filter(
            Q(course__in=visible_courses(user), _proctor_assigned=True) |
            Q(source="category", source_id__in=CategoryQuiz.objects.filter(teacher=user).values("id"))).distinct()
    return qs.none()

def exam_context(exam):
    snapshot = exam.context_snapshot or {}
    if snapshot.get("test_name"):
        title = snapshot["test_name"]
    elif exam.source == "section":
        title = Quiz.objects.filter(pk=exam.source_id).values_list("section__title", flat=True).first()
    elif exam.source == "category":
        title = CategoryQuiz.objects.filter(pk=exam.source_id).values_list("title", flat=True).first()
    else:
        title = None
    return {"user_id": exam.user_id, "user_name": snapshot.get("user_name") or exam.user.get_full_name().strip() or exam.user.username,
        "test_name": snapshot.get("test_name") or title or f"Avvalgi test #{exam.source_id}",
        "course_id": exam.course_id, "course_name": snapshot.get("course_name") or (exam.course.title if exam.course else "Kursga ulanmagan umumiy test"),
        "group_name": snapshot.get("group_name") or (exam.user.group.name if exam.user.group else "Guruh biriktirilmagan"),
        "context_at_start": bool(snapshot), "session_id": str(exam.pk), "session_status": exam.status,
        "mode": exam.mode, "strict": bool(exam.policy.get("strict")), "started_at": exam.started_at,
        "deadline": exam.deadline, "ended_at": exam.ended_at, "policy_action": exam.policy_action}

def snapshot_context(user, quiz, course):
    return {"user_name": user.get_full_name().strip() or user.username, "test_name": quiz.section.title if isinstance(quiz, Quiz) and quiz.section_id else getattr(quiz, "title", f"Test #{quiz.pk}"),
        "course_name": course.title if course else "Umumiy test", "group_name": user.group.name if user.group_id else "Guruh biriktirilmagan"}

def existing_receipt(exam, event_id):
    receipt = ProctorEventReceipt.objects.select_related("event").filter(client_event_id=event_id).first()
    event = receipt.event if receipt else ProctoringEvent.objects.filter(event_id=event_id).first()
    if event and event.exam_id != exam.pk:
        raise ValidationError("Hodisa identifikatori ushbu sessiyaga mos emas.")
    return event.duplicate_of or event if event else None

def record_browser_event(exam, data):
    event_type = ALIASES.get(data["event_type"], data["event_type"])
    previous = existing_receipt(exam, data["event_id"])
    if previous:
        if previous.source != "browser" or previous.event_type != event_type:
            raise ValidationError("Hodisa identifikatori boshqa manba yoki tur uchun ishlatilgan.")
        return previous
    now = timezone.now()
    recent = exam.events.filter(source="browser", duplicate_of=None, event_type=event_type, review_status="pending", received_at__gte=now-timedelta(seconds=2)).order_by("-received_at").first()
    if recent:
        recent.occurrences += 1
        recent.last_received_at = now
        recent.save(update_fields=["occurrences", "last_received_at"])
        event = recent
    else:
        related = exam.events.filter(source="browser", duplicate_of=None, received_at__gte=now-timedelta(seconds=2), event_type__in=INCIDENTS).order_by("-received_at").first()
        occurred = data.get("occurred_at")
        event = ProctoringEvent.objects.create(exam=exam, user=exam.user, event_id=data["event_id"], event_type=event_type, source="browser", occurred_at=occurred,
            last_received_at=now, details={"detail": data.get("detail", ""), "counted_warning": related is None and event_type in INCIDENTS,
            "incident_key": related.details.get("incident_key", str(related.event_id)) if related else str(uuid.uuid4()),
            "client_time_reliable": occurred is not None and abs((occurred-now).total_seconds()) <= 300,
            "provenance": "client_report_unverified", "screenshot_available": False})
    ProctorEventReceipt.objects.create(client_event_id=data["event_id"], event=event)
    return event

def recalculate_progress(exam):
    if exam.source != "section" or not exam.course_id:
        return
    quiz = Quiz.objects.filter(pk=exam.source_id).select_related("section").first()
    if not quiz or not quiz.section_id:
        return
    passed = QuizResult.objects.filter(user=exam.user, quiz=quiz, is_passed=True).order_by("-percent").first()
    SectionProgress.objects.update_or_create(user=exam.user, section=quiz.section, defaults={"is_completed": bool(passed), "score_percent": passed.percent if passed else 0, "completed_at": passed.finished_at if passed else None})
    total = exam.course.sections.count()
    completed = SectionProgress.objects.filter(user=exam.user, section__course=exam.course, is_completed=True).count()
    percent = round(100 * completed / total) if total else 0
    CourseProgress.objects.update_or_create(user=exam.user, course=exam.course, defaults={"progress_percent": percent, "is_completed": percent >= 100, "completed_at": timezone.now() if percent >= 100 else None})

def synchronize_score_policy(exam, actor):
    """Only an authorized human's confirmed decision can impose zero."""
    from .exams import finalize
    confirmed = exam.events.filter(duplicate_of=None, review_status="confirmed", review_version__gt=0,
        decisions__decision="confirmed", event_type__in=INCIDENTS).exclude(source="simulation").exists()
    should_zero = bool(exam.policy.get("strict")) and confirmed
    previously_zero = exam.policy_action.get("type") == "zero_confirmed_violation"
    if not should_zero and not previously_zero:
        return False
    if should_zero and exam.status == "active":
        exam = finalize(exam, "terminated", "confirmed_policy_violation; human_review", zero_policy=True)
    result_model = QuizResult if exam.source == "section" else CategoryQuizAttempt
    result = result_model.objects.filter(pk=exam.result.get("id"), user=exam.user, quiz_id=exam.source_id).first()
    original = exam.policy_action.get("original_result") or {
        "percent": exam.result.get("raw_percent", exam.result.get("percent", 0)),
        "is_passed": exam.result.get("raw_is_passed", exam.result.get("is_passed", False)),
    }
    if should_zero:
        exam.result.update(percent=0, is_passed=False, raw_percent=original["percent"], raw_is_passed=original["is_passed"], score_policy="zero_confirmed_violation")
        exam.policy_action = {"type": "zero_confirmed_violation", "applied_by": actor.pk, "applied_at": timezone.now().isoformat(), "original_result": original}
        if result:
            result.percent, result.is_passed = 0, False
    else:
        exam.result.update(percent=original["percent"], is_passed=original["is_passed"], score_policy="human_decision_reversed")
        exam.policy_action = {"type": "decision_reversed", "reversed_by": actor.pk, "reversed_at": timezone.now().isoformat(), "original_result": original}
        if result:
            result.percent, result.is_passed = original["percent"], original["is_passed"]
    if result:
        result.save(update_fields=["percent", "is_passed"])
    exam.save(update_fields=["result", "policy_action", "updated_at"])
    recalculate_progress(exam)
    audit(actor, "proctor.score_policy", exam, type=exam.policy_action["type"], result_id=exam.result.get("id"))
    return should_zero

def guard_legacy_submission(user, quiz, source):
    from .proctor_policy import course_policy
    course = quiz.section.course if source == "section" and quiz.section_id else visible_courses(user).filter(category=quiz.category).first() if source == "category" else None
    policy = course_policy(course)
    active = ExamSession.objects.filter(user=user, source=source, source_id=quiz.pk, status="active").first()
    if active or policy["strict"] or policy["mode"] == "controlled":
        raise ValidationError({"detail": "Bu test himoyalangan sessiya orqali topshiriladi.", "managed_exam_required": True})
