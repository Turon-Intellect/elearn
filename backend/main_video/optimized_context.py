from collections import defaultdict

from django.db.models import Avg, Count
from django.db.models import prefetch_related_objects

from .face_verification import build_face_verification_status_map
from .models import (
    Quiz,
    QuizResult,
    QuizSession,
    Section,
    SectionProgress,
    Video,
    VideoProgress,
    VideoRating,
    VideoView,
)


def _coerce_instances(items):
    if items is None:
        return []
    if isinstance(items, list):
        return items
    return list(items)


def _serialize_quiz_result(result):
    if result is None:
        return None
    return {
        "id": result.id,
        "total_questions": result.total_questions,
        "correct_answers": result.correct_answers,
        "percent": result.percent,
        "is_passed": result.is_passed,
        "started_at": result.started_at,
        "finished_at": result.finished_at,
    }


def build_video_access_map(videos, user, progress_map=None):
    video_list = _coerce_instances(videos)
    if not video_list:
        return {}

    if not getattr(user, "is_authenticated", False):
        return {video.id: False for video in video_list}

    if getattr(user, "role", None) in ("admin", "teacher"):
        return {video.id: True for video in video_list}

    section_ids = {video.section_id for video in video_list if video.section_id}
    if not section_ids:
        return {video.id: False for video in video_list}

    sections = list(
        Section.objects.filter(id__in=section_ids).select_related("course")
    )
    course_ids = {section.course_id for section in sections}

    ordered_sections = Section.objects.filter(course_id__in=course_ids).order_by("course_id", "order", "id").values(
        "id",
        "course_id",
    )
    previous_section_ids = {}
    last_section_by_course = {}
    for row in ordered_sections:
        course_id = row["course_id"]
        section_id = row["id"]
        previous_section_ids[section_id] = last_section_by_course.get(course_id)
        last_section_by_course[course_id] = section_id

    required_previous_sections = {
        section_id for section_id in previous_section_ids.values() if section_id is not None
    }
    completed_sections = set(
        SectionProgress.objects.filter(
            user=user,
            section_id__in=required_previous_sections,
            is_completed=True,
        ).values_list("section_id", flat=True)
    )

    section_access_map = {}
    for section in sections:
        previous_section_id = previous_section_ids.get(section.id)
        section_access_map[section.id] = bool(
            not section.course.is_blocked
            and not section.is_blocked
            and (
                previous_section_id is None
                or previous_section_id in completed_sections
            )
        )

    section_video_rows = list(
        Video.objects.filter(section_id__in=section_ids)
        .order_by("section_id", "order", "id")
        .values("id", "section_id")
    )
    first_video_by_section = {}
    previous_video_by_video = {}
    last_video_by_section = {}
    section_video_ids = []
    for row in section_video_rows:
        video_id = row["id"]
        section_id = row["section_id"]
        section_video_ids.append(video_id)
        first_video_by_section.setdefault(section_id, video_id)
        previous_video_by_video[video_id] = last_video_by_section.get(section_id)
        last_video_by_section[section_id] = video_id

    if progress_map is None:
        progress_map = {
            progress.video_id: progress
            for progress in VideoProgress.objects.filter(
                user=user,
                video_id__in=section_video_ids,
            )
        }

    completed_video_ids = {
        video_id
        for video_id, progress in progress_map.items()
        if getattr(progress, "is_completed", False)
    }

    access_map = {}
    for video in video_list:
        if not section_access_map.get(video.section_id, False):
            access_map[video.id] = False
            continue
        if video.is_blocked:
            access_map[video.id] = False
            continue
        if video.id in completed_video_ids:
            access_map[video.id] = True
            continue
        if first_video_by_section.get(video.section_id) == video.id:
            access_map[video.id] = True
            continue
        previous_video_id = previous_video_by_video.get(video.id)
        access_map[video.id] = bool(previous_video_id and previous_video_id in completed_video_ids)
    return access_map


def build_video_serializer_context(videos, request=None, base_context=None):
    context = dict(base_context or {})
    if request is not None:
        context["request"] = request

    user = getattr(request, "user", None)
    video_list = _coerce_instances(videos)
    prefetch_related_objects(video_list, "resources")
    if not video_list or not getattr(user, "is_authenticated", False):
        return context

    video_ids = [video.id for video in video_list]
    section_ids = {video.section_id for video in video_list if video.section_id}
    progress_queryset = VideoProgress.objects.filter(
        user=user,
        video__section_id__in=section_ids,
    )
    progress_map = {progress.video_id: progress for progress in progress_queryset}

    context["video_progress_map"] = {
        video_id: progress_map[video_id]
        for video_id in video_ids
        if video_id in progress_map
    }
    context["video_access_map"] = build_video_access_map(video_list, user, progress_map=progress_map)
    context["video_user_rating_map"] = {
        rating.video_id: rating.rating
        for rating in VideoRating.objects.filter(user=user, video_id__in=video_ids)
    }
    context["video_average_rating_map"] = {
        row["video_id"]: round(row["avg_rating"] or 0, 2)
        for row in VideoRating.objects.filter(video_id__in=video_ids)
        .values("video_id")
        .annotate(avg_rating=Avg("rating"))
    }
    context["video_views_count_map"] = {
        row["video_id"]: int(row["total"] or 0)
        for row in VideoView.objects.filter(video_id__in=video_ids)
        .values("video_id")
        .annotate(total=Count("id"))
    }
    context["video_face_status_map"] = build_face_verification_status_map(user, "video", video_ids)
    return context


def build_quiz_access_map(quizzes, user):
    quiz_list = _coerce_instances(quizzes)
    if not quiz_list:
        return {}

    if not getattr(user, "is_authenticated", False):
        return {quiz.id: False for quiz in quiz_list}

    if getattr(user, "role", None) in ("admin", "teacher"):
        return {quiz.id: True for quiz in quiz_list}

    section_ids = {quiz.section_id for quiz in quiz_list if quiz.section_id}
    section_video_ids = defaultdict(list)
    all_video_ids = []
    for video_id, section_id in Video.objects.filter(section_id__in=section_ids).values_list("id", "section_id"):
        section_video_ids[section_id].append(video_id)
        all_video_ids.append(video_id)

    completed_video_ids = set(
        VideoProgress.objects.filter(
            user=user,
            video_id__in=all_video_ids,
            is_completed=True,
        ).values_list("video_id", flat=True)
    )

    quizzes_to_unlock = []
    access_map = {}
    for quiz in quiz_list:
        if not quiz.section_id:
            access_map[quiz.id] = False
            continue

        missing_video_exists = any(
            video_id not in completed_video_ids
            for video_id in section_video_ids.get(quiz.section_id, [])
        )
        if missing_video_exists:
            access_map[quiz.id] = False
            continue

        if quiz.is_blocked:
            quizzes_to_unlock.append(quiz.id)
            quiz.is_blocked = False
        access_map[quiz.id] = True

    if quizzes_to_unlock:
        Quiz.objects.filter(id__in=quizzes_to_unlock, is_blocked=True).update(is_blocked=False)

    return access_map


def _build_quiz_result_map(queryset, *order_fields):
    result_map = {}
    for result in queryset.order_by("quiz_id", *order_fields):
        result_map.setdefault(result.quiz_id, _serialize_quiz_result(result))
    return result_map


def build_quiz_serializer_context(quizzes, request=None, base_context=None):
    context = dict(base_context or {})
    if request is not None:
        context["request"] = request

    user = getattr(request, "user", None)
    quiz_list = _coerce_instances(quizzes)
    if not quiz_list or not getattr(user, "is_authenticated", False):
        return context

    quiz_ids = [quiz.id for quiz in quiz_list]
    result_queryset = QuizResult.objects.filter(user=user, quiz_id__in=quiz_ids)

    context["quiz_access_map"] = build_quiz_access_map(quiz_list, user)
    context["quiz_face_status_map"] = build_face_verification_status_map(user, "section_quiz", quiz_ids)
    context["quiz_attempts_count_map"] = {
        row["quiz_id"]: row["total"]
        for row in result_queryset.values("quiz_id").annotate(total=Count("id"))
    }
    context["quiz_user_result_map"] = _build_quiz_result_map(
        result_queryset,
        "-finished_at",
        "-created_at",
    )
    context["quiz_user_best_result_map"] = _build_quiz_result_map(
        result_queryset,
        "-percent",
        "-finished_at",
        "-created_at",
    )

    session_map = {}
    session_queryset = QuizSession.objects.filter(
        user=user,
        quiz_id__in=quiz_ids,
        is_submitted=False,
    ).order_by("quiz_id", "-created_at", "-id")
    for session in session_queryset:
        session_map.setdefault(session.quiz_id, session)
    context["quiz_session_map"] = session_map
    return context
