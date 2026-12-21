"""Browse real local lesson files and the existing question banks."""
from django.core.exceptions import SuspiciousFileOperation
from django.db.models import Count
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from main_video.models import Video, Quiz
from .access import visible_courses, visible_category_quizzes


def file_exists(field):
    try:
        return bool(field and field.storage.exists(field.name))
    except (OSError, ValueError, SuspiciousFileOperation):
        return False


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def local_library(request):
    courses = visible_courses(request.user)
    course_id = request.query_params.get("course")
    if course_id:
        try:
            courses = courses.filter(pk=int(course_id))
        except ValueError:
            raise ValidationError({"course": "Kurs ID butun son bo‘lsin."})
    videos, missing, files = [], 0, set()
    for video in Video.objects.filter(section__course__in=courses).select_related("section__course").order_by("section__course__title", "section__order", "order", "id"):
        if not file_exists(video.video_file):
            missing += 1
            continue
        files.add(video.video_file.name)
        course = video.section.course
        allowed = video.check_video_access(request.user)
        videos.append({"id": video.pk, "title": video.title, "course": course.pk, "course_title": course.title,
            "section_title": video.section.title, "is_accessible": allowed,
            "is_demo": video.video_file.name.startswith("intellect_demo/"),
            "url": f"/categories/courses/{course.category_id}/videos/{course.pk}?video={video.pk}"})
    tests = []
    for quiz in Quiz.objects.filter(section__course__in=courses).select_related("section__course").annotate(actual_questions=Count("questions")).filter(actual_questions__gt=0).order_by("section__course__title", "section__order", "id"):
        allowed, reason, _ = quiz.get_access_state(request.user)
        tests.append({"id": quiz.pk, "source": "section", "title": quiz.section.title, "course": quiz.section.course_id,
            "course_title": quiz.section.course.title, "question_count": quiz.actual_questions,
            "selected_count": min(quiz.questions_count, quiz.actual_questions), "minutes": quiz.time_limit,
            "is_accessible": allowed, "reason": reason,
            "url": f"/intellect/exams?quiz={quiz.pk}&source=section"})
    category_quizzes = visible_category_quizzes(request.user)
    if course_id:
        category_quizzes = category_quizzes.filter(category_id__in=courses.values("category_id"))
    for quiz in category_quizzes.annotate(actual_questions=Count("category_questions")).filter(actual_questions__gt=0).order_by("title", "id"):
        allowed, reason, _ = quiz.can_start(request.user)
        tests.append({"id": quiz.pk, "source": "category", "title": quiz.title, "course": None,
            "course_title": "Umumiy test", "question_count": quiz.actual_questions,
            "selected_count": min(quiz.questions_count, quiz.actual_questions), "minutes": quiz.time_limit_minutes,
            "is_accessible": allowed, "reason": reason,
            "url": f"/intellect/exams?quiz={quiz.pk}&source=category"})
    return Response({"videos": videos, "tests": tests, "summary": {"video_lessons": len(videos),
        "video_files": len(files), "missing_video_files": missing, "tests": len(tests),
        "questions": sum(test["question_count"] for test in tests)},
        "detail": "Ro‘yxatda faqat loyiha omborida mavjud video fayllari va bazadagi savolli testlar ko‘rsatiladi. Kurs ruxsatlari va dars ketma-ketligi saqlanadi."})
