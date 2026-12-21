import random
from datetime import timedelta
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from main_video.models import Users, Quiz, CategoryQuiz, QuizResult, CategoryQuizAttempt, QuizSession, CategoryQuizSession, SectionProgress, CourseProgress
from main_video.exam_face_access import consume_test_face_entry, assert_test_face_session, requires_test_face, test_face_payload
from .access import visible_courses, visible_category_quizzes, visible_students, is_admin, can_manage_course
from .audit import audit, sanitize_metadata
from .models import ExamSession, CourseAudience, ProctoringEvent, ExamCameraConsent
from .planning import IntellectPagination
from .proctoring import INCIDENTS, ALIASES, EVENT_LABELS, record_browser_event, snapshot_context
from .proctor_policy import course_policy

class ExamSelection(serializers.Serializer):
    source = serializers.ChoiceField(choices=["section", "category"])
    source_id = serializers.IntegerField(min_value=1)

def resolve_exam_selection(user, data):
    if user.role not in ("student", "teacher", "admin"):
        raise PermissionDenied()
    if data["source"] == "section":
        quiz = get_object_or_404(Quiz.objects.select_related("section__course"), pk=data["source_id"], section__course__in=visible_courses(user))
        course = quiz.section.course
        allowed, reason, _ = quiz.get_access_state(user)
        minutes = quiz.time_limit
    else:
        quiz = get_object_or_404(visible_category_quizzes(user), pk=data["source_id"])
        course = visible_courses(user).filter(category=quiz.category).first()
        allowed, reason, _ = quiz.can_start(user)
        minutes = quiz.time_limit_minutes
    if not allowed:
        raise PermissionDenied(reason)
    return quiz, course, minutes

def quiz_for(exam):
    return (Quiz if exam.source == "section" else CategoryQuiz).objects.get(pk=exam.source_id)

def questions_for(exam):
    quiz = quiz_for(exam)
    return quiz.questions if exam.source == "section" else quiz.category_questions

@transaction.atomic
def finalize(exam, status="submitted", reason="", zero_policy=False):
    exam = ExamSession.objects.select_for_update().select_related("user").get(pk=exam.pk)
    if exam.status != "active":
        return exam
    now = timezone.now()
    quiz = quiz_for(exam)
    key = {str(pk): str(answer) for pk, answer in questions_for(exam).filter(pk__in=exam.question_ids).values_list("pk", "correct_answer")}
    correct = sum(exam.answers.get(str(qid)) == key.get(str(qid)) for qid in exam.question_ids if str(qid) in key)
    total = len(exam.question_ids)
    score = round(100 * correct / total, 2) if total else 0
    raw_score = score
    raw_passed = score >= quiz.pass_percent
    if zero_policy:
        score = 0
    passed = raw_passed and not zero_policy
    if now >= exam.deadline and status != "terminated":
        status = "expired"
    data = dict(user=exam.user, quiz=quiz, total_questions=total, correct_answers=correct, percent=score,
                is_passed=passed, started_at=exam.started_at, finished_at=min(now, exam.deadline))
    if exam.source == "section":
        result = QuizResult.objects.create(**data)
        QuizSession.objects.filter(user=exam.user, quiz=quiz, is_submitted=False).update(is_submitted=True, submitted_at=now)
        if passed and quiz.section_id:
            SectionProgress.objects.update_or_create(user=exam.user, section=quiz.section, defaults={"score_percent": score, "is_completed": True, "completed_at": now})
            all_sections = quiz.section.course.sections.count()
            completed = SectionProgress.objects.filter(user=exam.user, section__course=quiz.section.course, is_completed=True).count()
            progress = round(100 * completed / all_sections) if all_sections else 0
            CourseProgress.objects.update_or_create(user=exam.user, course=quiz.section.course, defaults={"progress_percent": progress, "is_completed": progress >= 100, "completed_at": now if progress >= 100 else None})
    else:
        result = CategoryQuizAttempt.objects.create(**data, time_exceeded=status == "expired", question_ids=exam.question_ids)
        CategoryQuizSession.objects.filter(user=exam.user, quiz=quiz, is_submitted=False).update(is_submitted=True, submitted_at=now)
    exam.status, exam.ended_at, exam.termination_reason = status, now, reason
    exam.result = {"id": result.pk, "percent": score, "is_passed": passed, "correct_answers": correct, "total_questions": total}
    if zero_policy:
        exam.result.update(raw_percent=raw_score, raw_is_passed=raw_passed, score_policy="zero_confirmed_violation")
    exam.save()
    audit(exam.user, "exam." + status, exam, {"reason": reason, "percent": score})
    return exam

def exam_payload(exam, include_questions=True):
    if exam.status == "active" and timezone.now() >= exam.deadline:
        exam = finalize(exam, "expired", "server_deadline")
    questions = {q.pk: q for q in questions_for(exam).filter(pk__in=exam.question_ids)} if include_questions else {}
    return {"id": str(exam.pk), "source": exam.source, "source_id": exam.source_id, "status": exam.status,
        "started_at": exam.started_at, "deadline": exam.deadline, "server_now": timezone.now(), "answers": exam.answers,
        "policy": exam.policy, "mode": exam.mode, "result": exam.result, "termination_reason": exam.termination_reason,
        "policy_action": exam.policy_action, "context": exam.context_snapshot,
        "camera": camera_payload(exam),
        "face_verification": test_face_payload(exam.user, "section_quiz" if exam.source == "section" else "category_quiz", exam.source_id)
            if requires_test_face(exam.user, "section_quiz" if exam.source == "section" else "category_quiz") else {"requires_face_verification": False},
        "questions": [{"id": pk, "question": questions[pk].question, "options": [{"value": str(i), "text": getattr(questions[pk], f"option{i}")} for i in exam.option_order.get(str(pk), [1, 2, 3, 4])]} for pk in exam.question_ids if pk in questions],
        "warnings": exam.events.filter(duplicate_of=None, details__counted_warning=True).count()}

def camera_payload(exam):
    consent = ExamCameraConsent.objects.filter(exam=exam).first()
    return {"enabled": exam.mode == "controlled" and bool(exam.policy.get("camera_enabled")),
        "consent_active": bool(consent and not consent.revoked_at),
        "frame_storage_consent": bool(consent and consent.frame_storage_consent),
        "checks_count": consent.checks_count if consent else 0,
        "last_checked_at": consent.last_checked_at if consent else None,
        "last_face_count": consent.last_face_count if consent else None}

def visible_exams(user):
    qs = ExamSession.objects.select_related("course", "user")
    if is_admin(user):
        return qs
    if user.role == "student":
        return qs.filter(user=user)
    if user.role == "teacher":
        from django.db.models import Q
        return qs.filter(Q(user=user) | Q(user__in=visible_students(user), course__in=visible_courses(user))).distinct()
    if user.role == "leader":
        return qs.filter(user__in=visible_students(user), course__in=visible_courses(user))
    return qs.none()

class ExamRate(UserRateThrottle):
    rate = "180/min"
    scope = "exam_requests"

class CameraFrameRate(UserRateThrottle):
    rate = "6/min"
    scope = "proctor_camera"

class ExamViewSet(viewsets.GenericViewSet):
    permission_classes = (IsAuthenticated,)
    throttle_classes = (ExamRate,)
    pagination_class = IntellectPagination
    lookup_value_regex = r"[0-9a-fA-F-]{36}"

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if self.action == "camera_frame" and int(request.META.get("CONTENT_LENGTH") or 0) > 1152 * 1024:
            raise ValidationError("Kamera kadri va forma hajmi ruxsat etilgan chegaradan katta.")

    @action(detail=False, methods=["post"])
    def preflight(self, request):
        form = ExamSelection(data=request.data)
        form.is_valid(raise_exception=True)
        quiz, course, minutes = resolve_exam_selection(request.user, form.validated_data)
        policy = course_policy(course)
        from .proctor_camera import camera_model_status
        return Response({"authenticated": True, "checked_at": timezone.now(), "context": snapshot_context(request.user, quiz, course),
            "policy": policy, "minutes": minutes,
            "face_verification": test_face_payload(request.user, "section_quiz" if form.validated_data["source"] == "section" else "category_quiz", quiz.pk)
                if requires_test_face(request.user, "section_quiz" if form.validated_data["source"] == "section" else "category_quiz") else {"requires_face_verification": False},
            "camera_model": camera_model_status() if policy["camera_enabled"] else {"available": False, "not_required": True}})
    def get_queryset(self):
        return visible_exams(self.request.user)
    def get_object(self):
        exam = super().get_object()
        if exam.user_id == self.request.user.pk and exam.status == "active" and self.action != "resume":
            assert_test_face_session(self.request.user, "section_quiz" if exam.source == "section" else "category_quiz",
                                     exam.source_id, f"exam:{exam.pk}")
        return exam
    def list(self, request):
        qs = self.get_queryset()
        if request.query_params.get("active"):
            qs = qs.filter(status="active")
        page = self.paginate_queryset(qs)
        return self.get_paginated_response([exam_payload(obj, include_questions=False) for obj in page])
    def retrieve(self, request, pk=None):
        return Response(exam_payload(self.get_object()))
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def resume(self, request, pk=None):
        exam = self.get_object()
        if exam.user_id != request.user.pk:
            raise PermissionDenied()
        if exam.status == "active":
            consume_test_face_entry(request.user, "section_quiz" if exam.source == "section" else "category_quiz",
                                    exam.source_id, f"exam:{exam.pk}")
        return Response(exam_payload(exam))
    @transaction.atomic
    def create(self, request):
        class Start(ExamSelection):
            consent = serializers.BooleanField()
            camera_consent = serializers.BooleanField(default=False)
            frame_storage_consent = serializers.BooleanField(default=False)
            camera_permission_granted = serializers.BooleanField(default=False)
        form = Start(data=request.data)
        form.is_valid(raise_exception=True)
        if not form.validated_data["consent"]:
            raise ValidationError("Test nazorati qoidalariga rozilik kerak.")
        if request.user.role not in ("student", "teacher", "admin"):
            raise PermissionDenied()
        Users.objects.select_for_update().get(pk=request.user.pk)
        active = ExamSession.objects.filter(user=request.user, status="active").first()
        if active and active.deadline <= timezone.now():
            finalize(active, "expired", "server_deadline")
            active = None
        source, pk = form.validated_data["source"], form.validated_data["source_id"]
        if active:
            if active.source == source and active.source_id == pk:
                consume_test_face_entry(request.user, "section_quiz" if source == "section" else "category_quiz",
                                        pk, f"exam:{active.pk}")
                return Response(exam_payload(active))
            return Response({"detail": "Boshqa test sessiyasi faol. Uni avval yakunlang.", "active_exam_id": str(active.pk)}, status=409)
        quiz, course, minutes = resolve_exam_selection(request.user, form.validated_data)
        policy = course_policy(course)
        if policy["camera_enabled"]:
            from .proctor_camera import camera_model_status, CameraModelUnavailable
            if not form.validated_data["camera_consent"] or not form.validated_data["camera_permission_granted"]:
                raise ValidationError("Nazoratli test uchun kamera roziligi va brauzer ruxsati kerak.")
            if policy["store_camera_frames"] and not form.validated_data["frame_storage_consent"]:
                raise ValidationError("Ushbu test siyosatida tegishli kadrni saqlashga alohida rozilik kerak.")
            if not camera_model_status()["available"]:
                raise CameraModelUnavailable()
        legacy = (QuizSession if source == "section" else CategoryQuizSession).objects.get_or_create_active(request.user, quiz)
        ids = list(legacy.question_ids)
        if not ids:
            raise ValidationError("Test savollari mavjud emas.")
        random.SystemRandom().shuffle(ids)
        order = {}
        for qid in ids:
            choices = [1, 2, 3, 4]
            if policy["shuffle_options"]:
                random.SystemRandom().shuffle(choices)
            order[str(qid)] = choices
        now = timezone.now()
        # Legacy serializers allocate question selections during GET requests.
        # Only this explicit, consented start begins a timed exam. Resuming an
        # active ExamSession returned above always preserves its deadline.
        start = now
        exam = ExamSession.objects.create(user=request.user, source=source, source_id=pk, course=course,
            legacy_session_id=legacy.pk, question_ids=ids, option_order=order, policy=policy,
            started_at=start, deadline=start + timedelta(minutes=max(1, minutes)),
            mode=policy["mode"], context_snapshot=snapshot_context(request.user, quiz, course))
        consume_test_face_entry(request.user, "section_quiz" if source == "section" else "category_quiz",
                                pk, f"exam:{exam.pk}")
        if policy["camera_enabled"]:
            ExamCameraConsent.objects.create(exam=exam, user=request.user, granted_at=now,
                frame_storage_consent=policy["store_camera_frames"] and form.validated_data["frame_storage_consent"])
            audit(request.user, "proctor.camera_consent_granted", exam, frame_storage=policy["store_camera_frames"] and form.validated_data["frame_storage_consent"])
        audit(request.user, "exam.started", exam)
        return Response(exam_payload(exam), status=201)
    @action(detail=True, methods=["patch"])
    @transaction.atomic
    def answers(self, request, pk=None):
        exam = get_object_or_404(self.get_queryset().select_for_update(), pk=pk, user=request.user)
        assert_test_face_session(request.user, "section_quiz" if exam.source == "section" else "category_quiz",
                                 exam.source_id, f"exam:{exam.pk}")
        if exam.status != "active" or timezone.now() >= exam.deadline:
            return Response(exam_payload(exam), status=409)
        values = request.data.get("answers")
        if not isinstance(values, dict) or len(values) > len(exam.question_ids):
            raise ValidationError("Javoblar formati noto‘g‘ri.")
        allowed = {str(i) for i in exam.question_ids}
        if any(str(k) not in allowed or str(v) not in ("1", "2", "3", "4") for k, v in values.items()):
            raise ValidationError("Sessiyaga kirmaydigan savol yoki variant yuborildi.")
        exam.answers.update({str(k): str(v) for k, v in values.items()})
        exam.save(update_fields=["answers", "updated_at"])
        return Response({"saved_at": exam.updated_at, "answers": exam.answers})
    @action(detail=True, methods=["post"])
    def finish(self, request, pk=None):
        exam = self.get_object()
        if exam.user_id != request.user.pk:
            raise PermissionDenied()
        return Response(exam_payload(finalize(exam)))
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def event(self, request, pk=None):
        exam = get_object_or_404(self.get_queryset().select_for_update(), pk=pk, user=request.user)
        class EventForm(serializers.Serializer):
            event_id = serializers.UUIDField()
            event_type = serializers.ChoiceField(choices=sorted((set(EVENT_LABELS) - {"camera_no_face", "camera_multiple_faces", "camera_check", "camera_consent_revoked"}) | set(ALIASES)))
            occurred_at = serializers.DateTimeField(required=False)
            detail = serializers.CharField(max_length=1000, required=False, allow_blank=True)
        form = EventForm(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if exam.status == "active":
            record_browser_event(exam, data)
            # Browser/AI signals await human review; they never impose zero.
        return Response(exam_payload(exam))

    @action(detail=True, methods=["post"], url_path="camera-frame", throttle_classes=[CameraFrameRate])
    @transaction.atomic
    def camera_frame(self, request, pk=None):
        from .proctor_camera import process_camera_frame, purge_expired_evidence
        purge_expired_evidence(limit=20)
        exam = get_object_or_404(self.get_queryset().select_for_update(), pk=pk, user=request.user)
        class FrameForm(serializers.Serializer):
            event_id = serializers.UUIDField()
            occurred_at = serializers.DateTimeField(required=False)
            frame = serializers.FileField()
        form = FrameForm(data=request.data)
        form.is_valid(raise_exception=True)
        return Response(process_camera_frame(exam, form.validated_data, form.validated_data["frame"]))

    @action(detail=True, methods=["post"], url_path="camera-revoke")
    @transaction.atomic
    def camera_revoke(self, request, pk=None):
        from .proctor_camera import purge_evidence
        from .models import ProctorEvidence
        exam = get_object_or_404(self.get_queryset().select_for_update(), pk=pk, user=request.user)
        consent = get_object_or_404(ExamCameraConsent, exam=exam, user=request.user)
        if not consent.revoked_at:
            consent.revoked_at = timezone.now()
            consent.save(update_fields=["revoked_at"])
            for item in ProctorEvidence.objects.filter(event__exam=exam, purged_at=None):
                purge_evidence(item, "consent_revoked", request.user)
            ProctoringEvent.objects.create(exam=exam, user=request.user, source="server", event_type="camera_consent_revoked",
                details={"detail": "Foydalanuvchi kamera roziligini qaytarib oldi.", "provenance": "authenticated_user_action"})
            audit(request.user, "proctor.camera_consent_revoked", exam)
        return Response(exam_payload(exam))


# Keep the established import name used by the router.
from .proctor_reviews import ProctorEventViewSet as ProctorViewSet
