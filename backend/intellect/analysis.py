"""Deterministic offline provider. No external calls or invented references."""
from collections import defaultdict
from typing import Protocol
from django.db.models import Avg, Count
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from main_video.models import QuizResult, CategoryQuizAttempt, VideoProgress, Video, Quiz, ActivityEvent, Vazifa_bajarish, Section
from .access import visible_courses, visible_students, visible_groups, visible_category_quizzes, is_admin
from .materials import scoped_materials, can_read_material
from .models import ExamSession, ProctoringEvent, StudyTask, LegalCase

class AnalysisProvider(Protocol):
    def analyze(self, student, courses): ...

class AIAnalysisService:
    mode = "Deterministik AI demo — qoidalar asosida"
    formula = "O‘zlashtirish = mavzularning oxirgi test foizlari o‘rtachasi. Kuchli ≥80; zaif <60; takrorlash 60–79. Trend = oxirgi 5 urinish o‘rtachasi − oldingi 5."
    def analyze(self, student, courses):
        rows = list(QuizResult.objects.filter(user=student, quiz__section__course__in=courses).order_by("created_at", "id").values("quiz_id", "quiz__section__title", "quiz__section__course_id", "percent", "created_at"))
        latest = {}
        for row in rows:
            latest[row["quiz_id"]] = row
        topics = [{"id": row["quiz_id"], "title": row["quiz__section__title"], "course": row["quiz__section__course_id"], "score": round(row["percent"], 1), "state": "strong" if row["percent"] >= 80 else "weak" if row["percent"] < 60 else "review"} for row in latest.values()]
        scores = [row["percent"] for row in rows]
        trend = round(sum(scores[-5:]) / 5 - sum(scores[-10:-5]) / 5, 1) if len(scores) >= 10 else None
        submissions = Vazifa_bajarish.objects.filter(user=student, missiya__section__course__in=courses)
        from .assignments import scoped_assignments
        assignments = scoped_assignments(student).count()
        saved_sessions = ExamSession.objects.filter(user=student, course__in=courses).exclude(status="active")
        correct, incorrect = 0, 0
        for exam in saved_sessions:
            correct += exam.result.get("correct_answers", 0)
            incorrect += max(0, exam.result.get("total_questions", 0) - exam.result.get("correct_answers", 0))
        return {"mode": self.mode, "formula": self.formula, "insufficient_data": len(rows) < 3,
            "detail": "Kamida 3 urinish tavsiya etiladi." if len(rows) < 3 else "Mavjud o‘quv natijalari asosida hisoblandi.",
            "overall": round(sum(t["score"] for t in topics) / len(topics), 1) if topics else None,
            "topics": topics, "attempt_count": len(rows), "trend": trend,
            "answer_evidence": {"correct": correct, "incorrect_or_unanswered": incorrect, "detail": "Saqlangan himoyalangan test sessiyalari; eski urinishlarda savol kesimi yo‘q."},
            "assignments": {"total": assignments, "submitted": submissions.values("missiya").distinct().count(), "approved": submissions.filter(is_approved=True).values("missiya").distinct().count()},
            "activity": {"completed_videos": VideoProgress.objects.filter(user=student, video__section__course__in=courses, is_completed=True).count()},
            "history": [{"date": r["created_at"].isoformat(), "score": r["percent"]} for r in rows[-20:]]}

class RecommendationService:
    def recommend(self, student, analysis):
        # Existing, accessible lessons/materials only. No model-generated URLs.
        items, seen = [], set()
        for topic in sorted(analysis["topics"], key=lambda t: (t["score"], t["id"])):
            if topic["score"] >= 80:
                continue
            reason = f"{topic['title']}: oxirgi natija {topic['score']}%. Asosiy tushunchalarni takrorlang."
            videos = Video.objects.filter(section__quiz__id=topic["id"]).select_related("section__course")
            for video in videos:
                if video.check_video_access(student) and video.video_file and video.video_file.storage.exists(video.video_file.name):
                    items.append({"kind": "lesson", "title": video.title, "reason": reason, "url": f"/categories/courses/{video.section.course_id}/videos/{video.pk}", "id": video.pk})
            for material in scoped_materials(student).filter(video__section__quiz__id=topic["id"]):
                if material.pk not in seen and can_read_material(student, material) and (material.lecture_text or (material.file and material.file.storage.exists(material.file.name))):
                    seen.add(material.pk)
                    items.append({"kind": "material", "title": material.title, "reason": reason, "url": f"/intellect/materials?material={material.pk}", "id": material.pk})
            if Quiz.objects.filter(pk=topic["id"]).exists():
                items.append({"kind": "test", "title": topic["title"] + " — mustahkamlash", "reason": reason, "url": f"/intellect/exams?quiz={topic['id']}", "id": topic["id"]})
        return items[:20]

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def analysis_view(request):
    student = request.user
    if request.query_params.get("student"):
        from django.shortcuts import get_object_or_404
        student = get_object_or_404(visible_students(request.user), pk=request.query_params["student"])
    elif student.role != "student":
        raise ValidationError("Tahlil uchun vakolatingizdagi kursantni tanlang.")
    courses = visible_courses(student).filter(pk__in=visible_courses(request.user))
    result = AIAnalysisService().analyze(student, courses)
    result["recommendations"] = RecommendationService().recommend(student, result)
    return Response(result)

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def catalog(request):
    courses = visible_courses(request.user)
    return Response({"role": request.user.role, "courses": list(courses.values("id", "title", "category_id")),
        "groups": list(visible_groups(request.user).values("id", "name")[:300]),
        "students": list(visible_students(request.user).values("id", "username", "first_name", "last_name", "group_id")[:500]),
        "lessons": list(Video.objects.filter(section__course__in=courses).values("id", "title", "section_id", "section__course_id")[:1500]),
        "sections": list(Section.objects.filter(course__in=courses).values("id", "title", "course_id")[:1000]),
        "quizzes": list(Quiz.objects.filter(section__course__in=courses).values("id", "section__title", "section__course_id")),
        "category_quizzes": list(visible_category_quizzes(request.user).values("id", "title"))})

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def monitoring(request):
    if request.user.role not in ("teacher", "leader", "admin") and not is_admin(request.user):
        raise PermissionDenied()
    students, courses = visible_students(request.user), visible_courses(request.user)
    params = request.query_params
    if params.get("group"):
        students = students.filter(group_id=params["group"])
    if params.get("student"):
        students = students.filter(pk=params["student"])
    if params.get("course"):
        courses = courses.filter(pk=params["course"])
    if params.get("subject"):
        courses = courses.filter(category_id=params["subject"])
    from .models import CourseAudience
    if params.get("course") or params.get("subject"):
        from django.db.models import Q
        students = students.filter(Q(assigned_courses__course__in=courses) | Q(group__assigned_courses__course__in=courses)).distinct()
    results = QuizResult.objects.filter(user__in=students, quiz__section__course__in=courses)
    events = ProctoringEvent.objects.filter(user__in=students, exam__course__in=courses)
    submissions = Vazifa_bajarish.objects.filter(user__in=students, missiya__section__course__in=courses)
    try:
        from datetime import date
        for key, suffix in (("from", "gte"), ("to", "lte")):
            if params.get(key):
                day = date.fromisoformat(params[key])
                results = results.filter(**{f"created_at__date__{suffix}": day})
                events = events.filter(**{f"received_at__date__{suffix}": day})
                submissions = submissions.filter(**{f"created_at__date__{suffix}": day})
    except ValueError:
        raise ValidationError("Sana YYYY-MM-DD formatida bo‘lsin.")
    stats = results.aggregate(mean=Avg("percent"), tests=Count("id"))
    learner_stats = {r["user_id"]: r for r in results.values("user_id").annotate(mean=Avg("percent"), tests=Count("id"))}
    from .models import AssignmentPolicy
    late = AssignmentPolicy.objects.filter(assignment__section__course__in=courses, due_at__lt=timezone.now()).exclude(assignment__vazifalar__user__in=students).count()
    return Response({"formula": "O‘rtacha = filtrdagi urinishlar foizlari o‘rtachasi; zaif mavzu <60%. Bajarilish = tasdiqlangan / yuborilgan topshiriqlar.",
        "learners": students.count(), "tests": stats["tests"], "mean": round(stats["mean"], 1) if stats["mean"] is not None else None,
        "submissions": submissions.count(), "approved": submissions.filter(is_approved=True).count(), "late_assignments": late,
        "proctor_events": events.count(), "pending_review": events.filter(review_status="pending").count(),
        "activity": VideoProgress.objects.filter(user__in=students, video__section__course__in=courses, is_completed=True).count(),
        "topics": list(results.values("quiz__section__title").annotate(mean=Avg("percent"), count=Count("id")).order_by("mean")),
        "rows": [{"id": u.pk, "name": u.get_full_name() or u.username, "group": u.group.name if u.group else None, **learner_stats.get(u.pk, {"mean": None, "tests": 0})} for u in students.select_related("group").order_by("id")[:100]],
        "row_limit": 100})
