from collections import defaultdict
import csv
import hashlib
from datetime import datetime, timedelta

from django.conf import settings
from django.core.cache import cache, caches
from django.db.models import Avg, Count, Max, Min, Q, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncWeek
from django.http import HttpResponse
from django.db.utils import OperationalError, ProgrammingError
from django.utils import timezone

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ParseError, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (
    ActivityEvent,
    CategoryQuiz,
    CategoryQuizAttempt,
    CategoryQuizGrant,
    Certificate,
    Course,
    CourseProgress,
    Quiz,
    QuizResult,
    Section,
    SectionProgress,
    Users,
    Vazifa_bajarish,
    Video,
    VideoView,
    VideoRating,
    VideoProgress,
)


def _to_int(value):
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None
def _to_bool(value):
    if value in (None, ""):
        return None
    if isinstance(value, bool):
        return value

    value = str(value).strip().lower()
    if value in ("1", "true", "yes", "ha"):
        return True
    if value in ("0", "false", "no", "yoq", "yo'q"):
        return False
    return None

def _pct(part, whole):
    if not whole:
        return 0.0
    return round((part / whole) * 100, 2)


def _iso(dt):
    return dt.isoformat() if dt else None


DASHBOARD_CACHE_VERSION = "dashboard-v3"


class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _absolute_asset_url(self, value):
        if not value:
            return None

        value = str(value)
        if value.startswith(("http://", "https://")):
            return value

        if value.startswith("/"):
            relative_path = value
        else:
            relative_path = f"{settings.MEDIA_URL.rstrip('/')}/{value.lstrip('/')}"

        request = getattr(self, "request", None)
        return request.build_absolute_uri(relative_path) if request else relative_path

    def _category_tables_ready(self):
        cached_state = getattr(self, "_category_tables_state", None)
        if cached_state is not None:
            return cached_state
        try:
            CategoryQuiz.objects.exists()
            CategoryQuizAttempt.objects.exists()
            CategoryQuizGrant.objects.exists()
            self._category_tables_state = True
        except (OperationalError, ProgrammingError):
            self._category_tables_state = False
        return self._category_tables_state

    def _build_cache_key(self, scope):
        raw = f"{DASHBOARD_CACHE_VERSION}:{scope}:{self.request.user.id}:{self.request.scheme}:{self.request.get_host()}:{self.request.query_params.urlencode()}"
        digest = hashlib.md5(raw.encode("utf-8")).hexdigest()
        return f"dashboard:{digest}"

    def _cache_backend(self):
        try:
            return caches["live_quiz"]
        except Exception:
            return cache

    def _cached(self, scope, builder, timeout=60):
        key = self._build_cache_key(scope)
        cache_backend = self._cache_backend()
        try:
            cached_payload = cache_backend.get(key)
        except Exception:
            cached_payload = cache.get(key)
        if cached_payload is not None:
            return cached_payload
        payload = builder()
        try:
            cache_backend.set(key, payload, timeout=timeout)
        except Exception:
            cache.set(key, payload, timeout=timeout)
        return payload

    def _parse_date(self, value, name):
        if not value:
            return None
        try:
            return datetime.strptime(value, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ParseError(f"{name} format xato. To'g'ri format: YYYY-MM-DD") from exc

    def _get_filters(self):
        qp = self.request.query_params
        date_from = self._parse_date(qp.get("from"), "from")
        date_to = self._parse_date(qp.get("to"), "to")
        if date_from and date_to and date_to < date_from:
            raise ParseError("to sanasi from sanasidan kichik bo'lmasligi kerak")

        student_page = _to_int(qp.get("student_page")) or 1
        student_page_size = _to_int(qp.get("student_page_size")) or 20

        student_page = max(student_page, 1)
        student_page_size = max(min(student_page_size, 100), 1)

        min_progress = _to_int(qp.get("min_progress"))
        max_progress = _to_int(qp.get("max_progress"))
        if min_progress is not None and max_progress is not None and max_progress < min_progress:
            raise ParseError("max_progress min_progress dan kichik bo'lmasligi kerak")

        student_status = (qp.get("student_status") or "").strip().lower() or None
        if student_status not in (None, "finished", "in_progress"):
            raise ParseError("student_status faqat finished yoki in_progress bo'lishi mumkin")

        return {
            "from": date_from,
            "to": date_to,
            "category_id": _to_int(qp.get("category")),
            "course_id": _to_int(qp.get("course")),
            "group_id": _to_int(qp.get("group")),
            "teacher_id": _to_int(qp.get("teacher")),
            "granularity": (qp.get("granularity") or "day").lower(),

            # yangi filterlar
            "search": (qp.get("search") or "").strip(),
            "student_status": student_status,
            "has_certificate": _to_bool(qp.get("has_certificate")),
            "min_progress": min_progress,
            "max_progress": max_progress,

            "section_id": _to_int(qp.get("section_id")),
            "section_completed": _to_bool(qp.get("section_completed")),
            "section_passed": _to_bool(qp.get("section_passed")),

            "student_page": student_page,
            "student_page_size": student_page_size,
        }
    def _paginate_items(self, items, page, page_size):
        page = max(int(page or 1), 1)
        page_size = max(int(page_size or 20), 1)

        total_items = len(items)
        total_pages = (total_items + page_size - 1) // page_size if total_items else 1

        if page > total_pages:
            page = total_pages

        start = (page - 1) * page_size
        end = start + page_size

        return {
            "items": items[start:end],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total_items": total_items,
                "total_pages": total_pages,
                "has_next": page < total_pages,
                "has_previous": page > 1,
            },
        }

    def _apply_date_range(self, qs, field_name, filters):
        if filters["from"]:
            qs = qs.filter(**{f"{field_name}__date__gte": filters["from"]})
        if filters["to"]:
            qs = qs.filter(**{f"{field_name}__date__lte": filters["to"]})
        return qs

    def _course_scope(self, filters):
        qs = Course.objects.all()
        if filters["category_id"]:
            qs = qs.filter(category_id=filters["category_id"])
        if filters["course_id"]:
            qs = qs.filter(id=filters["course_id"])
        if filters["teacher_id"]:
            qs = qs.filter(teacher__id=filters["teacher_id"])
        return qs.distinct()

    def _filter_course_progress(self, qs, filters):
        if filters["category_id"]:
            qs = qs.filter(course__category_id=filters["category_id"])
        if filters["course_id"]:
            qs = qs.filter(course_id=filters["course_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if filters["teacher_id"]:
            qs = qs.filter(course__teacher__id=filters["teacher_id"])
        return qs.distinct()

    def _filter_section_attempts(self, qs, filters):
        if filters["category_id"]:
            qs = qs.filter(quiz__section__course__category_id=filters["category_id"])
        if filters["course_id"]:
            qs = qs.filter(quiz__section__course_id=filters["course_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if filters["teacher_id"]:
            qs = qs.filter(quiz__section__course__teacher__id=filters["teacher_id"])
        return qs.distinct()

    def _filter_category_attempts(self, qs, filters):
        if filters["course_id"]:
            return qs.none()
        if filters["category_id"]:
            qs = qs.filter(quiz__category_id=filters["category_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if filters["teacher_id"]:
            qs = qs.filter(quiz__teacher_id=filters["teacher_id"])
        return qs

    def _filter_category_quizzes(self, qs, filters):
        if filters["course_id"]:
            return qs.none()
        if filters["category_id"]:
            qs = qs.filter(category_id=filters["category_id"])
        if filters["teacher_id"]:
            qs = qs.filter(teacher_id=filters["teacher_id"])
        return qs

    def _filter_video_views(self, qs, filters):
        if filters["category_id"]:
            qs = qs.filter(video__section__course__category_id=filters["category_id"])
        if filters["course_id"]:
            qs = qs.filter(video__section__course_id=filters["course_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if filters["teacher_id"]:
            qs = qs.filter(video__section__course__teacher__id=filters["teacher_id"])
        return qs

    def _group_brief(self, group):
        if not group:
            return None
        return {
            "id": group.id,
            "name": group.name,
        }

    def _teacher_brief(self, user):
        return {
            "id": user.id,
            "hemis_id": user.hemis_id,
            "first_name": user.first_name,
            "last_name": user.last_name,
        }

    def _student_brief(self, user):
        return {
            "id": user.id,
            "hemis_id": user.hemis_id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "full_name": (user.get_full_name() or user.hemis_id).strip(),
            "group": self._group_brief(getattr(user, "group", None)),
            "kurs": user.kurs,
            "image": self._absolute_asset_url(user.image),
        }

    def _course_brief(self, course):
        return {
            "id": course.id,
            "title": course.title,
            "category": {
                "id": course.category_id,
                "title": course.category.title if course.category else None,
            },
            "teachers": [self._teacher_brief(teacher) for teacher in course.teacher.all()],
        }

    def _section_brief(self, section):
        return {
            "id": section.id,
            "title": section.title,
            "order": section.order,
        }

    def _section_quiz_brief(self, quiz):
        return {
            "id": quiz.id,
            "pass_percent": quiz.pass_percent,
            "time_limit": quiz.time_limit,
            "questions_count": quiz.questions_count,
        }

    def _certificate_category(self, certificate):
        if not certificate:
            return None
        if certificate.category_id and getattr(certificate, "category", None):
            return certificate.category
        course = getattr(certificate, "course", None)
        if course and getattr(course, "category", None):
            return course.category
        return None

    def _certificate_brief(self, certificate):
        if not certificate:
            return None

        category = self._certificate_category(certificate)
        return {
            "id": certificate.id,
            "soha": certificate.soha or (category.title if category else None),
            "course_id": certificate.course_id,
            "course_title": certificate.course.title if certificate.course else None,
            "category_id": category.id if category else None,
            "category_title": category.title if category else None,
            "category_img": self._absolute_asset_url(category.img if category else None),
            "created_at": _iso(certificate.created_at),
            "completed_at": _iso(certificate.completed_at),
        }

    def _build_course_learning_rows(self, courses_qs, filters):
        courses = list(
            courses_qs.select_related("category").prefetch_related("teacher")
        )
        if not courses:
            return []

        course_ids = [course.id for course in courses]

        sections = list(
            Section.objects.filter(course_id__in=course_ids)
            .order_by("course_id", "order", "id")
        )
        sections_by_course = defaultdict(list)
        section_ids = []

        for section in sections:
            sections_by_course[section.course_id].append(section)
            section_ids.append(section.id)

        quiz_map = {
            quiz.section_id: quiz
            for quiz in Quiz.objects.filter(section_id__in=section_ids)
        }

        progress_qs = CourseProgress.objects.filter(course_id__in=course_ids).select_related(
            "user", "user__group"
        )
        if filters["group_id"]:
            progress_qs = progress_qs.filter(user__group_id=filters["group_id"])

        section_progress_qs = SectionProgress.objects.filter(
            section__course_id__in=course_ids
        ).select_related("user", "user__group", "section", "section__course")
        if filters["group_id"]:
            section_progress_qs = section_progress_qs.filter(user__group_id=filters["group_id"])

        result_qs = self._apply_date_range(
            self._filter_section_attempts(
                QuizResult.objects.filter(quiz__section__course_id__in=course_ids),
                filters,
            ),
            "finished_at",
            filters,
        ).select_related("user", "user__group", "quiz", "quiz__section", "quiz__section__course")

        certificate_qs = Certificate.objects.filter(
            course_id__in=course_ids,
            user__role="student",
        ).select_related("user", "user__group", "course", "course__category")
        if filters["group_id"]:
            certificate_qs = certificate_qs.filter(user__group_id=filters["group_id"])
        certificate_qs = self._apply_date_range(certificate_qs, "created_at", filters)

        course_user_ids = defaultdict(set)
        users_map = {}
        course_progress_map = {}
        section_progress_map = {}
        best_result_map = {}
        latest_result_map = {}
        attempts_count_map = defaultdict(int)
        latest_certificate_map = {}

        for progress in progress_qs:
            key = (progress.course_id, progress.user_id)
            course_progress_map[key] = progress
            course_user_ids[progress.course_id].add(progress.user_id)
            users_map[progress.user_id] = progress.user

        for section_progress in section_progress_qs:
            key = (section_progress.section.course_id, section_progress.user_id, section_progress.section_id)
            section_progress_map[key] = section_progress
            course_user_ids[section_progress.section.course_id].add(section_progress.user_id)
            users_map[section_progress.user_id] = section_progress.user

        for result in result_qs:
            section = result.quiz.section if result.quiz else None
            if not section:
                continue

            key = (section.course_id, result.user_id, section.id)
            attempts_count_map[key] += 1
            course_user_ids[section.course_id].add(result.user_id)
            users_map[result.user_id] = result.user

            current_best = best_result_map.get(key)
            current_best_tuple = (
                float(result.percent or 0),
                result.finished_at or result.created_at,
                result.created_at,
            )
            if not current_best or current_best_tuple > (
                    float(current_best.percent or 0),
                    current_best.finished_at or current_best.created_at,
                    current_best.created_at,
            ):
                best_result_map[key] = result

            current_latest = latest_result_map.get(key)
            current_latest_tuple = (
                result.finished_at or result.created_at,
                result.created_at,
                float(result.percent or 0),
            )
            if not current_latest or current_latest_tuple > (
                    current_latest.finished_at or current_latest.created_at,
                    current_latest.created_at,
                    float(current_latest.percent or 0),
            ):
                latest_result_map[key] = result

        for certificate in certificate_qs.order_by("-created_at", "-id"):
            key = (certificate.course_id, certificate.user_id)
            if key not in latest_certificate_map:
                latest_certificate_map[key] = certificate
            course_user_ids[certificate.course_id].add(certificate.user_id)
            users_map[certificate.user_id] = certificate.user

        search_value = (filters.get("search") or "").strip().lower()

        def _student_sort_key(item):
            return (
                item["status"] == "finished",
                item.get("avg_test_percent") or 0,
                item.get("last_activity_at") or "",
                item.get("first_name") or "",
                item.get("last_name") or "",
                item.get("hemis_id") or "",
            )

        def _section_sort_key(item):
            return (
                item["order"] if item["order"] is not None else 0,
                item["section_title"] or "",
            )

        course_rows = []

        for course in courses:
            teacher_names = " ".join(
                [
                    (f"{teacher.first_name or ''} {teacher.last_name or ''}".strip() or teacher.hemis_id or "")
                    for teacher in course.teacher.all()
                ]
            ).strip()

            course_search_blob = " ".join(
                [
                    course.title or "",
                    course.category.title if course.category else "",
                    teacher_names,
                ]
            ).lower()

            course_matches_search = not search_value or (search_value in course_search_blob)

            user_ids = sorted(
                course_user_ids.get(course.id, set()),
                key=lambda user_id: (
                    users_map[user_id].first_name or "",
                    users_map[user_id].last_name or "",
                    users_map[user_id].hemis_id or "",
                ),
            )

            students = []
            finished_users = []
            in_progress_users = []
            certified_users = []
            progress_values = []
            avg_test_values = []

            for user_id in user_ids:
                user = users_map[user_id]
                progress = course_progress_map.get((course.id, user_id))
                latest_certificate = latest_certificate_map.get((course.id, user_id))

                progress_percent = round(float(progress.progress_percent if progress else 0), 2)
                has_certificate = latest_certificate is not None
                is_finished = bool((progress and progress.is_completed) or has_certificate)

                latest_activity = progress.completed_at if progress and progress.completed_at else None
                if latest_certificate and (latest_activity is None or latest_certificate.created_at > latest_activity):
                    latest_activity = latest_certificate.created_at

                has_any_activity = bool(progress_percent > 0 or has_certificate)
                raw_best_section_percents = []
                raw_passed_sections_count = 0
                raw_completed_sections_count = 0
                section_items = []

                for section in sections_by_course.get(course.id, []):
                    key = (course.id, user_id, section.id)

                    section_progress = section_progress_map.get(key)
                    best_result = best_result_map.get(key)
                    latest_result = latest_result_map.get(key)
                    attempts_count = attempts_count_map.get(key, 0)

                    is_section_completed = bool(section_progress.is_completed) if section_progress else False
                    if is_section_completed:
                        raw_completed_sections_count += 1
                        has_any_activity = True

                    if best_result:
                        raw_best_section_percents.append(float(best_result.percent or 0))
                        has_any_activity = True
                        if best_result.is_passed:
                            raw_passed_sections_count += 1

                    current_activity = None
                    if latest_result:
                        current_activity = latest_result.finished_at or latest_result.created_at
                    elif section_progress and section_progress.completed_at:
                        current_activity = section_progress.completed_at

                    if current_activity and (latest_activity is None or current_activity > latest_activity):
                        latest_activity = current_activity

                    section_items.append(
                        {
                            "section_id": section.id,
                            "section_title": section.title,
                            "order": section.order,
                            "quiz_id": quiz_map.get(section.id).id if quiz_map.get(section.id) else None,

                            "_is_completed": is_section_completed,
                            "_is_passed": bool(best_result.is_passed) if best_result else False,

                            "completed_at": _iso(section_progress.completed_at) if section_progress else None,
                            "best_score_label": (
                                f"{best_result.correct_answers}/{best_result.total_questions}"
                                if best_result else None
                            ),
                            "best_percent": round(float(best_result.percent or 0), 2) if best_result else None,
                            "latest_percent": round(float(latest_result.percent or 0), 2) if latest_result else None,
                            "is_passed": bool(best_result.is_passed) if best_result else False,
                            "last_attempt_at": _iso(current_activity),
                        }
                    )
                section_items.sort(key=_section_sort_key)

                filtered_section_items = section_items

                if filters["section_id"]:
                    filtered_section_items = [
                        item for item in filtered_section_items
                        if item["section_id"] == filters["section_id"]
                    ]

                if filters["section_completed"] is not None:
                    filtered_section_items = [
                        item for item in filtered_section_items
                        if item["_is_completed"] == filters["section_completed"]
                    ]

                if filters["section_passed"] is not None:
                    filtered_section_items = [
                        item for item in filtered_section_items
                        if item["_is_passed"] == filters["section_passed"]
                    ]

                if (
                        filters["section_id"] is not None
                        or filters["section_completed"] is not None
                        or filters["section_passed"] is not None
                ) and not filtered_section_items:
                    continue

                visible_best_percents = [
                    item["best_percent"]
                    for item in filtered_section_items
                    if item["best_percent"] is not None
                ]

                visible_completed_sections_count = sum(
                    1 for item in filtered_section_items if item["_is_completed"]
                )

                visible_passed_sections_count = sum(
                    1 for item in filtered_section_items if item["_is_passed"]
                )

                avg_test_percent = (
                    round(sum(visible_best_percents) / len(visible_best_percents), 2)
                    if visible_best_percents else 0.0
                )

                if not has_any_activity and not is_finished:
                    continue

                student_search_blob = " ".join(
                    [
                        user.hemis_id or "",
                        user.first_name or "",
                        user.last_name or "",
                        user.get_full_name() or "",
                        getattr(user.group, "name", "") if getattr(user, "group", None) else "",
                        " ".join([item["section_title"] or "" for item in filtered_section_items]),
                    ]
                ).lower()

                if search_value and not course_matches_search and search_value not in student_search_blob:
                    continue

                if filters["student_status"] and filters["student_status"] != (
                        "finished" if is_finished else "in_progress"
                ):
                    continue

                if filters["has_certificate"] is not None and has_certificate != filters["has_certificate"]:
                    continue

                if filters["min_progress"] is not None and progress_percent < filters["min_progress"]:
                    continue

                if filters["max_progress"] is not None and progress_percent > filters["max_progress"]:
                    continue

                progress_values.append(progress_percent)
                if visible_best_percents:
                    avg_test_values.append(avg_test_percent)

                public_section_items = []
                for item in filtered_section_items:
                    cleaned = dict(item)
                    cleaned.pop("_is_completed", None)
                    cleaned.pop("_is_passed", None)
                    public_section_items.append(cleaned)

                student_row = {
                    "id": user.id,
                    "user_id": user.id,
                    "hemis_id": user.hemis_id,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "img": self._absolute_asset_url(user.image),
                    "group": self._group_brief(getattr(user, "group", None)),
                    "kurs": user.kurs,

                    "avg_test_percent": avg_test_percent,

                    "has_certificate": has_certificate,
                    "certificate_id": latest_certificate.id if latest_certificate else None,
                    "certificate_issued_at": _iso(latest_certificate.created_at) if latest_certificate else None,

                    "status": "finished" if is_finished else "in_progress",
                    "last_activity_at": _iso(latest_activity),

                    "sections_count": len(public_section_items),
                    "passed_sections_count": visible_passed_sections_count,

                    "sections": public_section_items,
                }

                students.append(student_row)
                if has_certificate:
                    certified_users.append(student_row)
                if is_finished:
                    finished_users.append(student_row)
                else:
                    in_progress_users.append(student_row)

            if search_value and not course_matches_search and not students:
                continue

            if not students:
                continue

            students.sort(key=_student_sort_key, reverse=True)
            finished_users.sort(key=_student_sort_key, reverse=True)
            in_progress_users.sort(key=_student_sort_key, reverse=True)
            certified_users.sort(
                key=lambda item: (
                    item.get("certificate_issued_at") or "",
                    item.get("first_name") or "",
                    item.get("last_name") or "",
                    item.get("hemis_id") or "",
                ),
                reverse=True,
            )

            students_count = len(students)
            finished_count = len(finished_users)
            in_progress_count = len(in_progress_users)
            certified_count = len(certified_users)

            paginated_students = self._paginate_items(
                students,
                filters["student_page"],
                filters["student_page_size"],
            )
            paginated_finished = self._paginate_items(
                finished_users,
                filters["student_page"],
                filters["student_page_size"],
            )
            paginated_in_progress = self._paginate_items(
                in_progress_users,
                filters["student_page"],
                filters["student_page_size"],
            )
            paginated_certified = self._paginate_items(
                certified_users,
                filters["student_page"],
                filters["student_page_size"],
            )

            course_rows.append(
                {
                    "course_id": course.id,
                    "course_title": course.title,

                    "category_id": course.category_id,
                    "category_title": course.category.title if course.category else None,
        "course_img": self._absolute_asset_url(course.img) if getattr(course, "img", None) else None,
                    "teachers": [self._teacher_brief(teacher) for teacher in course.teacher.all()],

                    "sections_count": len(sections_by_course.get(course.id, [])),
                    "students_count": students_count,

                    "finished_users_count": finished_count,
                    "finished": finished_count,

                    "completion_rate": _pct(finished_count, students_count),

                    "students": paginated_students["items"],
                    "students_pagination": paginated_students["pagination"],

                    "finished_users": paginated_finished["items"],
                    "finished_users_pagination": paginated_finished["pagination"],

                    "in_progress_users": paginated_in_progress["items"],
                    "in_progress_users_pagination": paginated_in_progress["pagination"],

                    "certified_users": paginated_certified["items"],
                    "certified_users_pagination": paginated_certified["pagination"],

                    "latest_certificate_at": certified_users[0]["certificate_issued_at"] if certified_users else None,
                }
            )
        course_rows.sort(
            key=lambda item: (
                item.get("finished_users_count") or 0,
                item.get("students_count") or 0,
                item.get("completion_rate") or 0,
                item.get("course_title") or "",
            ),
            reverse=True,
        )
        return course_rows
    def _build_login_activity_summary(self, days=30):
        days = max(int(days or 30), 1)
        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days - 1)

        try:
            login_qs = ActivityEvent.objects.filter(
                event_type="login",
                created_at__date__gte=start_date,
                created_at__date__lte=end_date,
            )

            daily_rows = login_qs.values("created_at__date").annotate(
                logins=Count("id"),
                unique_users=Count("user_id", distinct=True),
            )
            daily_map = {
                row["created_at__date"]: {
                    "logins": row["logins"],
                    "unique_users": row["unique_users"],
                    "users": [],
                }
                for row in daily_rows
            }

            daily_user_rows = (
                login_qs.values(
                    "created_at__date",
                    "user_id",
                    "user__hemis_id",
                    "user__first_name",
                    "user__last_name",
                    "user__image",
                    "role_snapshot",
                )
                .annotate(
                    login_count=Count("id"),
                    first_login_at=Min("created_at"),
                    last_login_at=Max("created_at"),
                )
                .order_by("created_at__date", "first_login_at", "user_id")
            )

            for row in daily_user_rows:
                current_date = row["created_at__date"]
                full_name = (
                    f"{(row['user__first_name'] or '').strip()} {(row['user__last_name'] or '').strip()}"
                ).strip() or row["user__hemis_id"]
                daily_map.setdefault(
                    current_date,
                    {
                        "logins": 0,
                        "unique_users": 0,
                        "users": [],
                    },
                )["users"].append(
                    {
                        "user_id": row["user_id"],
                        "hemis_id": row["user__hemis_id"],
                        "first_name": row["user__first_name"] or "",
                        "last_name": row["user__last_name"] or "",
                        "full_name": full_name,
                        "image": self._absolute_asset_url(row["user__image"]),
                        "role": row["role_snapshot"] or "unknown",
                        "login_count": row["login_count"],
                        "first_login_at": _iso(row["first_login_at"]),
                        "last_login_at": _iso(row["last_login_at"]),
                    }
                )

            role_breakdown = {
                (row["role_snapshot"] or "unknown"): {
                    "logins": row["logins"],
                    "unique_users": row["unique_users"],
                }
                for row in login_qs.values("role_snapshot").annotate(
                    logins=Count("id"),
                    unique_users=Count("user_id", distinct=True),
                )
            }

            total_logins = login_qs.count()
            unique_users = login_qs.values("user_id").distinct().count()
        except (OperationalError, ProgrammingError):
            daily_map = {}
            role_breakdown = {}
            total_logins = 0
            unique_users = 0

        series = []
        for offset in range(days):
            current_date = start_date + timedelta(days=offset)
            row = daily_map.get(current_date, {})
            series.append(
                {
                    "date": current_date.isoformat(),
                    "logins": row.get("logins", 0),
                    "unique_users": row.get("unique_users", 0),
                    "users": row.get("users", []),
                }
            )

        peak_day = None
        if total_logins:
            peak_day = max(
                series,
                key=lambda item: (item["logins"], item["unique_users"], item["date"]),
            )

        return {
            "range_days": days,
            "from": start_date.isoformat(),
            "to": end_date.isoformat(),
            "total_logins": total_logins,
            "unique_users": unique_users,
            "peak_day": peak_day,
            "role_breakdown": role_breakdown,
            "series": series,
        }

    def _build_video_views_summary(self, filters, limit=10):
        views_qs = self._apply_date_range(
            self._filter_video_views(VideoView.objects.all(), filters),
            "viewed_at",
            filters,
        )

        top_video_rows = views_qs.values(
            "video_id",
            "video__title",
            "video__section_id",
            "video__section__title",
            "video__section__course_id",
            "video__section__course__title",
        ).annotate(
            views_count=Count("id", distinct=True),
            unique_users=Count("user_id", distinct=True),
            last_viewed_at=Max("viewed_at"),
        ).order_by("-views_count", "-last_viewed_at", "video_id")

        top_course_rows = views_qs.values(
            "video__section__course_id",
            "video__section__course__title",
            "video__section__course__category_id",
            "video__section__course__category__title",
            "video__section__course__category__img",
            "video__section__course__img",
        ).annotate(
            views_count=Count("id", distinct=True),
            unique_users=Count("user_id", distinct=True),
            videos_count=Count("video_id", distinct=True),
            last_viewed_at=Max("viewed_at"),
        ).order_by("-views_count", "-last_viewed_at", "video__section__course_id")

        top_videos = [
            {
                "video_id": row["video_id"],
                "video_title": row["video__title"],
                "section_id": row["video__section_id"],
                "section_title": row["video__section__title"],
                "course_id": row["video__section__course_id"],
                "course_title": row["video__section__course__title"],
                "views_count": row["views_count"],
                "unique_users": row["unique_users"],
                "last_viewed_at": _iso(row["last_viewed_at"]),
            }
            for row in top_video_rows[:limit]
        ]

        top_courses = [
            {
                "course_id": row["video__section__course_id"],
                "course_title": row["video__section__course__title"],
                "category_id": row["video__section__course__category_id"],
                "category_title": row["video__section__course__category__title"],
                "category_img": self._absolute_asset_url(row["video__section__course__category__img"]),
                "course_img": self._absolute_asset_url(row["video__section__course__img"]),
                "views_count": row["views_count"],
                "unique_users": row["unique_users"],
                "videos_count": row["videos_count"],
                "last_viewed_at": _iso(row["last_viewed_at"]),
            }
            for row in top_course_rows[:limit]
        ]

        return {
            "totals": {
                "unique_views": views_qs.values("id").distinct().count(),
                "viewed_videos": views_qs.values("video_id").distinct().count(),
                "viewing_users": views_qs.values("user_id").distinct().count(),
                "courses_with_views": views_qs.values("video__section__course_id").distinct().count(),
            },
            "most_viewed_video": top_videos[0] if top_videos else None,
            "top_videos": top_videos,
            "course_views": top_courses,
        }

    def _accessible_category_quizzes(self, user):
        if not self._category_tables_ready():
            return CategoryQuiz.objects.none()
        qs = CategoryQuiz.objects.select_related("category", "teacher").all()
        if user.role == "admin":
            return qs
        if user.role == "teacher":
            return qs.filter(teacher=user)

        user_enabled = CategoryQuizGrant.objects.filter(
            user=user, is_enabled=True
        ).values_list("quiz_id", flat=True)
        group_enabled = CategoryQuizGrant.objects.filter(
            group_id=user.group_id, is_enabled=True
        ).values_list("quiz_id", flat=True)

        user_denied = CategoryQuizGrant.objects.filter(
            user=user, is_enabled=False
        ).values_list("quiz_id", flat=True)
        group_denied = CategoryQuizGrant.objects.filter(
            group_id=user.group_id, is_enabled=False
        ).values_list("quiz_id", flat=True)

        return qs.filter(
            Q(access_mode=CategoryQuiz.AccessMode.PUBLIC)
            | Q(id__in=user_enabled)
            | Q(id__in=group_enabled)
        ).exclude(id__in=user_denied).exclude(id__in=group_denied)

    def _recent_activity_for_user(self, user, filters, limit=10):
        events = []

        vp_qs = VideoProgress.objects.filter(
            user=user, is_completed=True, completed_at__isnull=False
        ).select_related("video", "video__section", "video__section__course")
        if filters["category_id"]:
            vp_qs = vp_qs.filter(video__section__course__category_id=filters["category_id"])
        if filters["course_id"]:
            vp_qs = vp_qs.filter(video__section__course_id=filters["course_id"])
        if filters["teacher_id"]:
            vp_qs = vp_qs.filter(video__section__course__teacher__id=filters["teacher_id"])
        vp_qs = self._apply_date_range(vp_qs, "completed_at", filters)

        for vp in vp_qs.order_by("-completed_at")[:10]:
            events.append(
                {
                    "timestamp": vp.completed_at,
                    "type": "video_completed",
                    "title": vp.video.title,
                    "meta": {
                        "video_id": vp.video_id,
                        "section_id": vp.video.section_id,
                        "course_id": vp.video.section.course_id,
                    },
                }
            )

        section_attempts = self._filter_section_attempts(
            QuizResult.objects.filter(user=user, finished_at__isnull=False).select_related(
                "quiz", "quiz__section", "quiz__section__course"
            ),
            filters,
        )
        section_attempts = self._apply_date_range(section_attempts, "finished_at", filters)
        for item in section_attempts.order_by("-finished_at")[:10]:
            events.append(
                {
                    "timestamp": item.finished_at,
                    "type": "section_quiz_submitted",
                    "title": item.quiz.section.title if item.quiz and item.quiz.section else "Section Quiz",
                    "meta": {
                        "quiz_id": item.quiz_id,
                        "percent": item.percent,
                        "is_passed": item.is_passed,
                    },
                }
            )

        if self._category_tables_ready():
            category_attempts = self._filter_category_attempts(
                CategoryQuizAttempt.objects.filter(user=user, finished_at__isnull=False).select_related("quiz"),
                filters,
            )
            category_attempts = self._apply_date_range(category_attempts, "finished_at", filters)
            for item in category_attempts.order_by("-finished_at")[:10]:
                events.append(
                    {
                        "timestamp": item.finished_at,
                        "type": "category_quiz_submitted",
                        "title": item.quiz.title if item.quiz else "Category Quiz",
                        "meta": {
                            "quiz_id": item.quiz_id,
                            "percent": item.percent,
                            "is_passed": item.is_passed,
                        },
                    }
                )

        certs = Certificate.objects.filter(user=user).select_related("course")
        if filters["category_id"]:
            certs = certs.filter(category_id=filters["category_id"])
        if filters["course_id"]:
            certs = certs.filter(course_id=filters["course_id"])
        if filters["teacher_id"]:
            certs = certs.filter(course__teacher__id=filters["teacher_id"])
        certs = self._apply_date_range(certs, "created_at", filters)

        for cert in certs.order_by("-created_at")[:10]:
            events.append(
                {
                    "timestamp": cert.created_at,
                    "type": "certificate_issued",
                    "title": cert.course.title if cert.course else "Certificate",
                    "meta": {
                        "certificate_id": cert.id,
                        "course_id": cert.course_id,
                    },
                }
            )

        events.sort(key=lambda x: x["timestamp"], reverse=True)
        trimmed = []
        for event in events[:limit]:
            trimmed.append(
                {
                    "timestamp": _iso(event["timestamp"]),
                    "type": event["type"],
                    "title": event["title"],
                    "meta": event["meta"],
                }
            )
        return trimmed

    def _build_student_summary(self, user, filters):
        now = timezone.now()
        course_scope = self._course_scope(filters)

        cp_qs = self._filter_course_progress(CourseProgress.objects.filter(user=user), filters)
        total_courses = course_scope.count()
        completed_courses = cp_qs.filter(is_completed=True).count()
        in_progress_courses = cp_qs.filter(progress_percent__gt=0, progress_percent__lt=100).count()
        avg_course_progress = round(float(cp_qs.aggregate(avg=Avg("progress_percent"))["avg"] or 0), 2)

        sections_scope = Section.objects.filter(course__in=course_scope)
        total_sections = sections_scope.count()
        completed_sections = SectionProgress.objects.filter(
            user=user, section__in=sections_scope, is_completed=True
        ).count()

        videos_scope = Video.objects.filter(section__in=sections_scope)
        total_videos = videos_scope.count()
        completed_videos = VideoProgress.objects.filter(
            user=user, video__in=videos_scope, is_completed=True
        ).count()

        progress_overview = {
            "courses": {
                "total": total_courses,
                "completed": completed_courses,
                "in_progress": in_progress_courses,
                "completion_percent": _pct(completed_courses, total_courses),
                "average_progress_percent": avg_course_progress,
            },
            "sections": {
                "total": total_sections,
                "completed": completed_sections,
                "completion_percent": _pct(completed_sections, total_sections),
            },
            "videos": {
                "total": total_videos,
                "completed": completed_videos,
                "completion_percent": _pct(completed_videos, total_videos),
            },
        }

        upcoming_section_quizzes = []
        section_quizzes = Quiz.objects.select_related("section", "section__course").filter(
            is_blocked=False, section__in=sections_scope
        )
        for quiz in section_quizzes[:10]:
            total_sec_videos = Video.objects.filter(section=quiz.section).count()
            completed_sec_videos = VideoProgress.objects.filter(
                user=user, video__section=quiz.section, is_completed=True
            ).count()
            can_take = quiz.section.check_access(user) and (
                total_sec_videos == 0 or completed_sec_videos == total_sec_videos
            )

            best_attempt = QuizResult.objects.filter(user=user, quiz=quiz).order_by("-percent", "-finished_at").first()
            upcoming_section_quizzes.append(
                {
                    "quiz_id": quiz.id,
                    "type": "section_quiz",
                    "title": quiz.section.title if quiz.section else "Section Quiz",
                    "course_id": quiz.section.course_id if quiz.section else None,
                    "course_title": quiz.section.course.title if quiz.section and quiz.section.course else None,
                    "deadline": None,
                    "can_take": can_take,
                    "attempts_count": QuizResult.objects.filter(user=user, quiz=quiz).count(),
                    "best_score": best_attempt.percent if best_attempt else None,
                }
            )

        upcoming_category_quizzes = []
        if self._category_tables_ready():
            category_quizzes = self._filter_category_quizzes(
                self._accessible_category_quizzes(user).filter(
                    is_blocked=False
                ).filter(
                    Q(available_until__isnull=True) | Q(available_until__gte=now)
                ),
                filters,
            ).order_by("available_until", "id")

            for quiz in category_quizzes[:10]:
                can_start, blocked_reason, _ = quiz.can_start(user, now=now)
                used = quiz.attempts_used(user)
                max_attempts = quiz.effective_max_attempts(user)
                upcoming_category_quizzes.append(
                    {
                        "quiz_id": quiz.id,
                        "type": "category_quiz",
                        "title": quiz.title,
                        "category_id": quiz.category_id,
                        "deadline": _iso(quiz.available_until),
                        "can_take": can_start,
                        "blocked_reason": blocked_reason,
                        "attempts_used": used,
                        "remaining_attempts": max(0, max_attempts - used),
                    }
                )

        section_attempt_rows = self._filter_section_attempts(
            QuizResult.objects.filter(user=user),
            filters,
        ).values(
            "quiz_id",
            "quiz__section__title",
            "quiz__section__course__title",
        ).annotate(
            attempts_count=Count("id"),
            best_score=Max("percent"),
            last_attempt=Max("finished_at"),
        ).order_by("-last_attempt")

        category_attempts = []
        if self._category_tables_ready():
            category_attempt_rows = self._filter_category_attempts(
                CategoryQuizAttempt.objects.filter(user=user),
                filters,
            ).values(
                "quiz_id",
                "quiz__title",
            ).annotate(
                attempts_count=Count("id"),
                best_score=Max("percent"),
                last_attempt=Max("finished_at"),
            ).order_by("-last_attempt")

            category_quiz_ids = [row["quiz_id"] for row in category_attempt_rows]
            category_map = {
                quiz.id: quiz
                for quiz in CategoryQuiz.objects.filter(id__in=category_quiz_ids)
            }

            for row in category_attempt_rows:
                quiz = category_map.get(row["quiz_id"])
                max_attempts = quiz.effective_max_attempts(user) if quiz else 0
                used = quiz.attempts_used(user) if quiz else row["attempts_count"]
                category_attempts.append(
                    {
                        "quiz_id": row["quiz_id"],
                        "title": row["quiz__title"],
                        "attempts_count": row["attempts_count"],
                        "best_score": row["best_score"],
                        "remaining_attempts": max(0, max_attempts - used),
                        "last_attempt": _iso(row["last_attempt"]),
                    }
                )

        attempts_status = {
            "section_quizzes": [
                {
                    "quiz_id": row["quiz_id"],
                    "title": row["quiz__section__title"],
                    "course_title": row["quiz__section__course__title"],
                    "attempts_count": row["attempts_count"],
                    "best_score": row["best_score"],
                    "last_attempt": _iso(row["last_attempt"]),
                }
                for row in section_attempt_rows[:10]
            ],
            "category_quizzes": category_attempts[:10],
        }

        cp_map = {cp.course_id: cp.progress_percent for cp in cp_qs}
        certified_ids = set(
            Certificate.objects.filter(user=user, course__in=course_scope).values_list("course_id", flat=True)
        )

        readiness_rows = []
        for course in course_scope.select_related("category"):
            progress_percent = float(cp_map.get(course.id, 0))
            has_certificate = course.id in certified_ids
            if has_certificate:
                status = "completed"
            elif progress_percent >= 100:
                status = "ready_to_issue"
            elif progress_percent >= 80:
                status = "near_completion"
            else:
                status = "in_progress"

            readiness_rows.append(
                {
                    "course_id": course.id,
                    "course_title": course.title,
                    "category_id": course.category_id,
                    "progress_percent": round(progress_percent, 2),
                    "status": status,
                    "has_certificate": has_certificate,
                }
            )

        readiness_rows.sort(key=lambda x: x["progress_percent"], reverse=True)
        certificate_status = {
            "ready_to_issue_count": sum(1 for row in readiness_rows if row["status"] == "ready_to_issue"),
            "closest_courses": readiness_rows[:10],
        }

        return {
            "role": "student",
            "user_id": user.id,
            "progress_overview": progress_overview,
            "upcoming_quizzes": {
                "section_quizzes": upcoming_section_quizzes,
                "category_quizzes": upcoming_category_quizzes,
            },
            "attempts_status": attempts_status,
            "certificate_status": certificate_status,
            "video_views": self._build_video_views_summary(filters),
            "recent_activity": self._recent_activity_for_user(user, filters, limit=12),
        }

    def _build_teacher_summary(self, user, filters):
        now = timezone.now()
        my_courses = self._course_scope(filters).filter(teacher=user).distinct()
        my_course_ids = list(my_courses.values_list("id", flat=True))
        my_courses_stats = self._build_course_learning_rows(my_courses, filters)

        section_attempts = self._filter_section_attempts(
            QuizResult.objects.filter(quiz__section__course_id__in=my_course_ids),
            filters,
        )
        if self._category_tables_ready():
            category_attempts = self._filter_category_attempts(
                CategoryQuizAttempt.objects.filter(quiz__teacher=user),
                filters,
            )
        else:
            category_attempts = CategoryQuizAttempt.objects.none()
        section_attempts = self._apply_date_range(section_attempts, "finished_at", filters)
        category_attempts = self._apply_date_range(category_attempts, "finished_at", filters)

        def _attempt_stats(qs):
            attempts = qs.count()
            passed = qs.filter(is_passed=True).count()
            avg_percent = float(qs.aggregate(avg=Avg("percent"))["avg"] or 0)
            best_percent = float(qs.aggregate(mx=Max("percent"))["mx"] or 0)
            students = qs.values("user_id").distinct().count()
            return {
                "attempts_count": attempts,
                "passed_count": passed,
                "pass_rate": _pct(passed, attempts),
                "avg_percent": round(avg_percent, 2),
                "best_percent": round(best_percent, 2),
                "unique_students": students,
            }

        quiz_analytics = {
            "section_quizzes": _attempt_stats(section_attempts),
            "category_quizzes": _attempt_stats(category_attempts),
        }
        total_attempts = quiz_analytics["section_quizzes"]["attempts_count"] + quiz_analytics["category_quizzes"]["attempts_count"]
        total_passed = quiz_analytics["section_quizzes"]["passed_count"] + quiz_analytics["category_quizzes"]["passed_count"]
        weighted_sum = (
            quiz_analytics["section_quizzes"]["avg_percent"] * quiz_analytics["section_quizzes"]["attempts_count"]
            + quiz_analytics["category_quizzes"]["avg_percent"] * quiz_analytics["category_quizzes"]["attempts_count"]
        )
        quiz_analytics["overall"] = {
            "attempts_count": total_attempts,
            "passed_count": total_passed,
            "pass_rate": _pct(total_passed, total_attempts),
            "avg_percent": round((weighted_sum / total_attempts) if total_attempts else 0, 2),
            "best_percent": max(
                quiz_analytics["section_quizzes"]["best_percent"],
                quiz_analytics["category_quizzes"]["best_percent"],
            ),
        }

        hard_section = section_attempts.values(
            "quiz_id",
            "quiz__section__title",
            "quiz__section__course__title",
        ).annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).filter(
            attempts__gt=0
        ).order_by("avg_percent", "attempts")[:5]

        hard_category = category_attempts.values(
            "quiz_id",
            "quiz__title",
        ).annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).filter(
            attempts__gt=0
        ).order_by("avg_percent", "attempts")[:5]

        hard_questions = {
            "note": "Question-level attempt log hali yo'q. Hozircha eng qiyin quizlar ko'rsatiladi.",
            "hard_section_quizzes": [
                {
                    "quiz_id": row["quiz_id"],
                    "title": row["quiz__section__title"],
                    "course_title": row["quiz__section__course__title"],
                    "attempts": row["attempts"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in hard_section
            ],
            "hard_category_quizzes": [
                {
                    "quiz_id": row["quiz_id"],
                    "title": row["quiz__title"],
                    "attempts": row["attempts"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in hard_category
            ],
        }

        pending_vazifalar = Vazifa_bajarish.objects.filter(
            is_approved=False,
            missiya__section__course_id__in=my_course_ids,
        ).select_related("user", "missiya", "missiya__section").order_by("-created_at")
        review_queue = {
            "pending_count": pending_vazifalar.count(),
            "items": [
                {
                    "submission_id": item.id,
                    "student_id": item.user_id,
                    "student_name": item.user.get_full_name() or item.user.hemis_id,
                    "section_id": item.missiya.section_id,
                    "section_title": item.missiya.section.title,
                    "missiya_id": item.missiya_id,
                    "created_at": _iso(item.created_at),
                }
                for item in pending_vazifalar[:20]
            ],
        }

        if self._category_tables_ready():
            grants = CategoryQuizGrant.objects.filter(quiz__teacher=user).select_related("quiz", "user", "group")
        else:
            grants = CategoryQuizGrant.objects.none()
        grant_summary = {
            "total_grants": grants.count(),
            "enabled": grants.filter(is_enabled=True).count(),
            "disabled": grants.filter(is_enabled=False).count(),
            "user_grants": grants.filter(user__isnull=False).count(),
            "group_grants": grants.filter(group__isnull=False).count(),
            "recent": [
                {
                    "grant_id": grant.id,
                    "quiz_id": grant.quiz_id,
                    "quiz_title": grant.quiz.title,
                    "target": (
                        {"type": "user", "id": grant.user_id, "name": grant.user.get_full_name() or grant.user.hemis_id}
                        if grant.user_id
                        else {"type": "group", "id": grant.group_id, "name": grant.group.name if grant.group else None}
                    ),
                    "is_enabled": grant.is_enabled,
                    "max_attempts": grant.max_attempts,
                    "updated_at": _iso(grant.updated_at),
                }
                for grant in grants.order_by("-updated_at")[:20]
            ],
        }

        cat_group_rows = category_attempts.values(
            "user__group_id", "user__group__name"
        ).annotate(
            attempts=Count("id"),
            students=Count("user_id", distinct=True),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).order_by("-attempts")

        sec_group_rows = section_attempts.values(
            "user__group_id", "user__group__name"
        ).annotate(
            attempts=Count("id"),
            students=Count("user_id", distinct=True),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).order_by("-attempts")

        group_breakdown = {
            "section_quizzes": [
                {
                    "group_id": row["user__group_id"],
                    "group_name": row["user__group__name"] or "No group",
                    "attempts": row["attempts"],
                    "students": row["students"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in sec_group_rows
            ],
            "category_quizzes": [
                {
                    "group_id": row["user__group_id"],
                    "group_name": row["user__group__name"] or "No group",
                    "attempts": row["attempts"],
                    "students": row["students"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in cat_group_rows
            ],
        }

        return {
            "role": "teacher",
            "user_id": user.id,
            "generated_at": _iso(now),

            "courses": my_courses_stats,
            "my_courses_stats": my_courses_stats,

            "quiz_analytics": quiz_analytics,
            "hard_questions": hard_questions,
            "review_queue": review_queue,
            "grant_summary": grant_summary,
            "group_breakdown": group_breakdown,
            "video_views": self._build_video_views_summary(filters),
        }

    def _build_admin_summary(self, filters):
        now = timezone.now()

        users_qs = Users.objects.all()
        platform_kpi = {
            "total_users": users_qs.count(),
            "active_7d": users_qs.filter(last_login__gte=now - timedelta(days=7)).count(),
            "active_30d": users_qs.filter(last_login__gte=now - timedelta(days=30)).count(),
            "login_activity_last_30_days": self._build_login_activity_summary(days=30),
            "roles": {
                row["role"]: row["count"]
                for row in users_qs.values("role").annotate(count=Count("id"))
            },
        }

        courses_scope = self._course_scope(filters)
        sections_scope = Section.objects.filter(course__in=courses_scope)
        videos_scope = Video.objects.filter(section__in=sections_scope)
        section_quizzes_scope = Quiz.objects.filter(section__in=sections_scope)
        if self._category_tables_ready():
            category_quizzes_scope = self._filter_category_quizzes(CategoryQuiz.objects.all(), filters)
        else:
            category_quizzes_scope = CategoryQuiz.objects.none()

        content_kpi = {
            "categories": Course.objects.filter(id__in=courses_scope).values("category_id").distinct().count(),
            "courses": courses_scope.count(),
            "sections": sections_scope.count(),
            "videos": videos_scope.count(),
            "section_quizzes": section_quizzes_scope.count(),
            "category_quizzes": category_quizzes_scope.count(),
        }

        section_attempts = self._apply_date_range(
            self._filter_section_attempts(QuizResult.objects.all(), filters),
            "finished_at",
            filters,
        )
        if self._category_tables_ready():
            category_attempts = self._apply_date_range(
                self._filter_category_attempts(CategoryQuizAttempt.objects.all(), filters),
                "finished_at",
                filters,
            )
        else:
            category_attempts = CategoryQuizAttempt.objects.none()

        section_attempts_count = section_attempts.count()
        section_passed = section_attempts.filter(is_passed=True).count()
        category_attempts_count = category_attempts.count()
        category_passed = category_attempts.filter(is_passed=True).count()

        progress_qs = self._filter_course_progress(CourseProgress.objects.all(), filters)
        progress_qs = self._apply_date_range(progress_qs, "completed_at", filters)
        progress_total = progress_qs.count()
        progress_completed = progress_qs.filter(is_completed=True).count()

        global_results = {
            "section_quiz": {
                "attempts": section_attempts_count,
                "pass_rate": _pct(section_passed, section_attempts_count),
                "avg_percent": round(float(section_attempts.aggregate(avg=Avg("percent"))["avg"] or 0), 2),
            },
            "category_quiz": {
                "attempts": category_attempts_count,
                "pass_rate": _pct(category_passed, category_attempts_count),
                "avg_percent": round(float(category_attempts.aggregate(avg=Avg("percent"))["avg"] or 0), 2),
            },
            "course_completion_rate": _pct(progress_completed, progress_total),
        }

        rating_qs = VideoRating.objects.filter(video__section__course__in=courses_scope)
        if filters["group_id"]:
            rating_qs = rating_qs.filter(user__group_id=filters["group_id"])
        rating_qs = self._apply_date_range(rating_qs, "created_at", filters)

        category_rating_rows = rating_qs.values(
            "video__section__course__category_id",
            "video__section__course__category__title",
            "video__section__course__category__img",
        ).annotate(
            ratings_count=Count("id"),
            avg_rating=Avg("rating"),
        ).order_by("-ratings_count", "-avg_rating")

        course_rating_rows = rating_qs.values(
            "video__section__course_id",
            "video__section__course__title",
            "video__section__course__category_id",
            "video__section__course__category__title",
            "video__section__course__category__img",
            "video__section__course__img",
        ).annotate(
            ratings_count=Count("id"),
            avg_rating=Avg("rating"),
        ).order_by("-ratings_count", "-avg_rating")

        teacher_rating_rows = rating_qs.values(
            "video__section__course__teacher__id",
            "video__section__course__teacher__hemis_id",
            "video__section__course__teacher__first_name",
            "video__section__course__teacher__last_name",
            "video__section__course__teacher__image",
        ).filter(
            video__section__course__teacher__id__isnull=False
        ).annotate(
            ratings_count=Count("id"),
            avg_rating=Avg("rating"),
            courses_count=Count("video__section__course", distinct=True),
        ).order_by("-ratings_count", "-avg_rating")

        teacher_rating_top = [
            {
                "teacher_id": row["video__section__course__teacher__id"],
                "hemis_id": row["video__section__course__teacher__hemis_id"],
                "teacher_name": (
                    f"{(row['video__section__course__teacher__first_name'] or '').strip()} "
                    f"{(row['video__section__course__teacher__last_name'] or '').strip()}"
                ).strip() or row["video__section__course__teacher__hemis_id"],
                "ratings_img": self._absolute_asset_url(row["video__section__course__teacher__image"]),
                "teacher_image": self._absolute_asset_url(row["video__section__course__teacher__image"]),
                "ratings_count": row["ratings_count"],
                "avg_rating": round(float(row["avg_rating"] or 0), 2),
                "courses_count": row["courses_count"],
            }
            for row in teacher_rating_rows[:10]
        ]

        category_rating_top = [
            {
                "category_id": row["video__section__course__category_id"],
                "category_title": row["video__section__course__category__title"],
                "category_img": self._absolute_asset_url(row["video__section__course__category__img"]),
                "ratings_count": row["ratings_count"],
                "avg_rating": round(float(row["avg_rating"] or 0), 2),
            }
            for row in category_rating_rows[:10]
        ]

        course_rating_top = [
            {
                "course_id": row["video__section__course_id"],
                "course_title": row["video__section__course__title"],
                "course_img": self._absolute_asset_url(row["video__section__course__img"]),
                "category_id": row["video__section__course__category_id"],
                "category_title": row["video__section__course__category__title"],
                "category_img": self._absolute_asset_url(row["video__section__course__category__img"]),
                "ratings_count": row["ratings_count"],
                "avg_rating": round(float(row["avg_rating"] or 0), 2),
            }
            for row in course_rating_rows[:10]
        ]

        rating_leaderboard = {
            "best_rated_category_by_count": category_rating_top[0] if category_rating_top else None,
            "best_rated_course_by_count": course_rating_top[0] if course_rating_top else None,
            "top_categories": category_rating_top,
            "top_courses": course_rating_top,
            "top_teachers": teacher_rating_top,
            "best_rated_teacher_by_count": teacher_rating_top[0] if teacher_rating_top else None,
            "totals": {
                "ratings_count": rating_qs.count(),
                "distinct_rated_videos": rating_qs.values("video_id").distinct().count(),
            },
        }

        certificate_qs = Certificate.objects.filter(user__role="student")
        if filters["category_id"]:
            certificate_qs = certificate_qs.filter(category_id=filters["category_id"])
        if filters["course_id"]:
            certificate_qs = certificate_qs.filter(course_id=filters["course_id"])
        if filters["group_id"]:
            certificate_qs = certificate_qs.filter(user__group_id=filters["group_id"])
        if filters["teacher_id"]:
            certificate_qs = certificate_qs.filter(course__teacher__id=filters["teacher_id"])
        certificate_qs = self._apply_date_range(certificate_qs, "created_at", filters)

        top_cert_students_rows = certificate_qs.values(
            "user_id",
            "user__hemis_id",
            "user__first_name",
            "user__last_name",
            "user__group_id",
            "user__group__name",
            "user__image",
        ).annotate(
            certificates_count=Count("id"),
            latest_certificate_at=Max("created_at"),
        ).order_by("-certificates_count", "-latest_certificate_at")

        top_cert_students = []
        for row in top_cert_students_rows[:10]:
            latest_certificate = certificate_qs.filter(user_id=row["user_id"]).select_related(
                "category",
                "course",
                "course__category",
            ).order_by("-created_at", "-id").first()
            latest_certificate_data = self._certificate_brief(latest_certificate)

            top_cert_students.append(
                {
                    "student_id": row["user_id"],
                    "hemis_id": row["user__hemis_id"],
                    "student_name": (
                        f"{(row['user__first_name'] or '').strip()} {(row['user__last_name'] or '').strip()}"
                    ).strip() or row["user__hemis_id"],
                    "group": {
                        "id": row["user__group_id"],
                        "name": row["user__group__name"],
                    } if row["user__group_id"] else None,
                    "image": self._absolute_asset_url(row["user__image"]),
                    "certificates_count": row["certificates_count"],
                    "latest_certificate_at": _iso(row["latest_certificate_at"]),
                    "latest_certificate": latest_certificate_data,
                    "latest_certificate_soha": (
                        latest_certificate_data["soha"] if latest_certificate_data else None
                    ),
                    "latest_certificate_course_id": (
                        latest_certificate_data["course_id"] if latest_certificate_data else None
                    ),
                    "latest_certificate_course_title": (
                        latest_certificate_data["course_title"] if latest_certificate_data else None
                    ),
                    "latest_certificate_category_id": (
                        latest_certificate_data["category_id"] if latest_certificate_data else None
                    ),
                    "latest_certificate_category_title": (
                        latest_certificate_data["category_title"] if latest_certificate_data else None
                    ),
                    "latest_certificate_category_img": (
                        latest_certificate_data["category_img"] if latest_certificate_data else None
                    ),
                }
            )

        if self._category_tables_ready():
            top_category_score_rows = category_attempts.values(
                "user_id",
                "user__hemis_id",
                "user__first_name",
                "user__last_name",
                "user__group_id",
                "user__group__name",
            ).annotate(
                attempts=Count("id"),
                total_score=Sum("percent"),
                avg_score=Avg("percent"),
                best_score=Max("percent"),
                passed_attempts=Count("id", filter=Q(is_passed=True)),
            ).order_by("-total_score", "-avg_score", "-best_score")
            top_category_students_by_score = [
                {
                    "student_id": row["user_id"],
                    "hemis_id": row["user__hemis_id"],
                    "student_name": (
                        f"{(row['user__first_name'] or '').strip()} {(row['user__last_name'] or '').strip()}"
                    ).strip() or row["user__hemis_id"],
                    "group": {
                        "id": row["user__group_id"],
                        "name": row["user__group__name"],
                    } if row["user__group_id"] else None,
                    "attempts": row["attempts"],
                    "total_score": round(float(row["total_score"] or 0), 2),
                    "avg_score": round(float(row["avg_score"] or 0), 2),
                    "best_score": round(float(row["best_score"] or 0), 2),
                    "pass_rate": _pct(row["passed_attempts"], row["attempts"]),
                }
                for row in top_category_score_rows[:10]
            ]
        else:
            top_category_students_by_score = []

        student_leaderboard = {
            "top_students_by_certificates": top_cert_students,
            "top_students_by_category_quiz_total_score": top_category_students_by_score,
        }



        all_courses_stats = self._build_course_learning_rows(courses_scope, filters)

        return {
            "role": "admin",
            "generated_at": _iso(now),

            "platform_kpi": platform_kpi,
            "content_kpi": content_kpi,
            "global_results": global_results,

            "all_courses_stats": all_courses_stats,

            "video_views": self._build_video_views_summary(filters),
            "rating_leaderboard": rating_leaderboard,
            "student_leaderboard": student_leaderboard,

        }

    def _build_common_summary(self, filters):
        section_attempts = self._apply_date_range(
            self._filter_section_attempts(QuizResult.objects.all(), filters),
            "finished_at",
            filters,
        )
        if self._category_tables_ready():
            category_attempts = self._apply_date_range(
                self._filter_category_attempts(CategoryQuizAttempt.objects.all(), filters),
                "finished_at",
                filters,
            )
        else:
            category_attempts = CategoryQuizAttempt.objects.none()
        course_progress = self._apply_date_range(
            self._filter_course_progress(CourseProgress.objects.all(), filters),
            "completed_at",
            filters,
        )

        total_attempts = section_attempts.count() + category_attempts.count()
        total_passed = section_attempts.filter(is_passed=True).count() + category_attempts.filter(is_passed=True).count()
        completed_progress = course_progress.filter(is_completed=True).count()

        headline = {
            "total_users": Users.objects.count(),
            "total_courses": self._course_scope(filters).count(),
            "attempts_in_range": total_attempts,
            "overall_pass_rate": _pct(total_passed, total_attempts),
            "completions_in_range": completed_progress,
        }

        course_rows = section_attempts.values(
            "quiz__section__course_id",
            "quiz__section__course__title",
        ).annotate(
            attempts=Count("id"),
            passed=Count("id", filter=Q(is_passed=True)),
            avg_percent=Avg("percent"),
        ).order_by("-attempts")

        quiz_rows_section = section_attempts.values(
            "quiz_id",
            "quiz__section__title",
        ).annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).order_by("-attempts")

        quiz_rows_category = category_attempts.values(
            "quiz_id",
            "quiz__title",
        ).annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        ).order_by("-attempts")

        group_rows = []
        section_group = section_attempts.values("user__group_id", "user__group__name").annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        )
        category_group = category_attempts.values("user__group_id", "user__group__name").annotate(
            attempts=Count("id"),
            avg_percent=Avg("percent"),
            passed=Count("id", filter=Q(is_passed=True)),
        )
        merged_groups = defaultdict(lambda: {"attempts": 0, "passed": 0, "percent_sum": 0.0})
        names = {}
        for row in section_group:
            gid = row["user__group_id"]
            names[gid] = row["user__group__name"] or "No group"
            merged_groups[gid]["attempts"] += row["attempts"]
            merged_groups[gid]["passed"] += row["passed"]
            merged_groups[gid]["percent_sum"] += float(row["avg_percent"] or 0) * row["attempts"]
        for row in category_group:
            gid = row["user__group_id"]
            names[gid] = row["user__group__name"] or "No group"
            merged_groups[gid]["attempts"] += row["attempts"]
            merged_groups[gid]["passed"] += row["passed"]
            merged_groups[gid]["percent_sum"] += float(row["avg_percent"] or 0) * row["attempts"]

        for gid, val in merged_groups.items():
            avg_percent = (val["percent_sum"] / val["attempts"]) if val["attempts"] else 0
            group_rows.append(
                {
                    "group_id": gid,
                    "group_name": names.get(gid) or "No group",
                    "attempts": val["attempts"],
                    "avg_percent": round(avg_percent, 2),
                    "pass_rate": _pct(val["passed"], val["attempts"]),
                }
            )
        group_rows.sort(key=lambda x: x["attempts"], reverse=True)

        drilldown = {
            "top_courses": [
                {
                    "course_id": row["quiz__section__course_id"],
                    "course_title": row["quiz__section__course__title"],
                    "attempts": row["attempts"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in course_rows[:10]
            ],
            "top_section_quizzes": [
                {
                    "quiz_id": row["quiz_id"],
                    "title": row["quiz__section__title"],
                    "attempts": row["attempts"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in quiz_rows_section[:10]
            ],
            "top_category_quizzes": [
                {
                    "quiz_id": row["quiz_id"],
                    "title": row["quiz__title"],
                    "attempts": row["attempts"],
                    "avg_percent": round(float(row["avg_percent"] or 0), 2),
                    "pass_rate": _pct(row["passed"], row["attempts"]),
                }
                for row in quiz_rows_category[:10]
            ],
            "top_groups": group_rows[:10],
        }

        return {
            "generated_at": _iso(timezone.now()),
            "filters": {
                "from": str(filters["from"]) if filters["from"] else None,
                "to": str(filters["to"]) if filters["to"] else None,
                "category": filters["category_id"],
                "course": filters["course_id"],
                "group": filters["group_id"],
                "teacher": filters["teacher_id"],
            },
            "headline": headline,
            "drilldown": drilldown,
            "video_views": self._build_video_views_summary(filters),
        }

    def _build_analytics(self, filters):
        trunc_map = {
            "day": TruncDay,
            "week": TruncWeek,
            "month": TruncMonth,
        }
        if filters["granularity"] not in trunc_map:
            raise ParseError("granularity faqat day/week/month bo'lishi mumkin")
        trunc_func = trunc_map[filters["granularity"]]

        section_attempts = self._apply_date_range(
            self._filter_section_attempts(QuizResult.objects.all(), filters),
            "finished_at",
            filters,
        )
        if self._category_tables_ready():
            category_attempts = self._apply_date_range(
                self._filter_category_attempts(CategoryQuizAttempt.objects.all(), filters),
                "finished_at",
                filters,
            )
        else:
            category_attempts = CategoryQuizAttempt.objects.none()

        section_rows = section_attempts.annotate(bucket=trunc_func("finished_at")).values("bucket").annotate(
            attempts=Count("id"),
            passed=Count("id", filter=Q(is_passed=True)),
            percent_sum=Sum("percent"),
        ).order_by("bucket")

        category_rows = category_attempts.annotate(bucket=trunc_func("finished_at")).values("bucket").annotate(
            attempts=Count("id"),
            passed=Count("id", filter=Q(is_passed=True)),
            percent_sum=Sum("percent"),
        ).order_by("bucket")

        completion_rows = self._apply_date_range(
            self._filter_course_progress(
                CourseProgress.objects.filter(is_completed=True, completed_at__isnull=False),
                filters,
            ),
            "completed_at",
            filters,
        ).annotate(bucket=trunc_func("completed_at")).values("bucket").annotate(
            completions=Count("id")
        ).order_by("bucket")

        merged = defaultdict(lambda: {"attempts": 0, "passed": 0, "percent_sum": 0.0, "completions": 0})
        for row in section_rows:
            key = row["bucket"].date().isoformat()
            merged[key]["attempts"] += row["attempts"]
            merged[key]["passed"] += row["passed"]
            merged[key]["percent_sum"] += float(row["percent_sum"] or 0)
        for row in category_rows:
            key = row["bucket"].date().isoformat()
            merged[key]["attempts"] += row["attempts"]
            merged[key]["passed"] += row["passed"]
            merged[key]["percent_sum"] += float(row["percent_sum"] or 0)
        for row in completion_rows:
            key = row["bucket"].date().isoformat()
            merged[key]["completions"] += row["completions"]

        series = []
        for key in sorted(merged.keys()):
            attempts = merged[key]["attempts"]
            passed = merged[key]["passed"]
            avg_percent = (merged[key]["percent_sum"] / attempts) if attempts else 0
            series.append(
                {
                    "bucket": key,
                    "attempts": attempts,
                    "pass_rate": _pct(passed, attempts),
                    "avg_percent": round(avg_percent, 2),
                    "completions": merged[key]["completions"],
                }
            )

        return {
            "granularity": filters["granularity"],
            "filters": {
                "from": str(filters["from"]) if filters["from"] else None,
                "to": str(filters["to"]) if filters["to"] else None,
                "category": filters["category_id"],
                "course": filters["course_id"],
                "group": filters["group_id"],
                "teacher": filters["teacher_id"],
            },
            "totals": {
                "attempts": section_attempts.count() + category_attempts.count(),
                "section_attempts": section_attempts.count(),
                "category_attempts": category_attempts.count(),
                "completions": sum(item["completions"] for item in series),
            },
            "series": series,
        }

    def _build_notifications(self, user, filters):
        now = timezone.now()
        items = []

        if user.role == "student":
            if self._category_tables_ready():
                upcoming = self._filter_category_quizzes(
                    self._accessible_category_quizzes(user).filter(
                        is_blocked=False,
                        available_until__isnull=False,
                        available_until__gte=now,
                        available_until__lte=now + timedelta(days=7),
                    ),
                    filters,
                ).order_by("available_until")
                for quiz in upcoming[:20]:
                    items.append(
                        {
                            "type": "deadline",
                            "title": f"Quiz muddati yaqin: {quiz.title}",
                            "meta": {
                                "quiz_id": quiz.id,
                                "deadline": _iso(quiz.available_until),
                            },
                        }
                    )

            cp_qs = self._filter_course_progress(CourseProgress.objects.filter(user=user), filters)
            for cp in cp_qs.filter(progress_percent__gte=80, progress_percent__lt=100).select_related("course")[:20]:
                items.append(
                    {
                        "type": "certificate",
                        "title": f"Sertifikatga yaqin: {cp.course.title}",
                        "meta": {
                            "course_id": cp.course_id,
                            "progress_percent": cp.progress_percent,
                        },
                    }
                )

        elif user.role == "teacher":
            my_course_ids = list(Course.objects.filter(teacher=user).values_list("id", flat=True))
            pending = Vazifa_bajarish.objects.filter(
                is_approved=False, missiya__section__course_id__in=my_course_ids
            ).count()
            if pending:
                items.append(
                    {
                        "type": "approval_queue",
                        "title": f"Tasdiqlanmagan vazifalar: {pending}",
                        "meta": {"pending_count": pending},
                    }
                )

            if self._category_tables_ready():
                expiring_quizzes = self._filter_category_quizzes(
                    CategoryQuiz.objects.filter(
                        teacher=user,
                        is_blocked=False,
                        available_until__isnull=False,
                        available_until__gte=now,
                        available_until__lte=now + timedelta(days=3),
                    ),
                    filters,
                ).order_by("available_until")
                for quiz in expiring_quizzes[:20]:
                    items.append(
                        {
                            "type": "deadline",
                            "title": f"Quiz yopilishiga oz qoldi: {quiz.title}",
                            "meta": {"quiz_id": quiz.id, "deadline": _iso(quiz.available_until)},
                        }
                    )

        elif user.role == "admin":
            pending = Vazifa_bajarish.objects.filter(is_approved=False).count()
            blocked = (
                Course.objects.filter(is_blocked=True).count()
                + Section.objects.filter(is_blocked=True).count()
                + Video.objects.filter(is_blocked=True).count()
                + Quiz.objects.filter(is_blocked=True).count()
            )
            if self._category_tables_ready():
                blocked += CategoryQuiz.objects.filter(is_blocked=True).count()
            if pending:
                items.append(
                    {
                        "type": "moderation",
                        "title": f"Moderatsiya navbati: {pending} ta vazifa",
                        "meta": {"pending_submissions": pending},
                    }
                )
            if blocked:
                items.append(
                    {
                        "type": "content_state",
                        "title": f"Bloklangan kontentlar: {blocked}",
                        "meta": {"blocked_total": blocked},
                    }
                )

        return {"count": len(items), "items": items[:30]}

    @action(detail=False, methods=["get"], url_path="student-summary")
    def student_summary(self, request):
        if request.user.role != "student":
            raise PermissionDenied("Faqat student uchun.")
        filters = self._get_filters()
        data = self._cached("student-summary", lambda: self._build_student_summary(request.user, filters))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="teacher-summary")
    def teacher_summary(self, request):
        if request.user.role not in ("teacher", "admin"):
            raise PermissionDenied("Faqat teacher/admin uchun.")
        filters = self._get_filters()
        data = self._cached("teacher-summary", lambda: self._build_teacher_summary(request.user, filters))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="admin-summary")
    def admin_summary(self, request):
        if request.user.role != "admin":
            raise PermissionDenied("Faqat admin uchun.")
        filters = self._get_filters()
        data = self._cached("admin-summary", lambda: self._build_admin_summary(filters))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="common-summary")
    def common_summary(self, request):
        filters = self._get_filters()
        data = self._cached("common-summary", lambda: self._build_common_summary(filters))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="analytics")
    def analytics(self, request):
        filters = self._get_filters()
        data = self._cached("analytics", lambda: self._build_analytics(filters))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="notifications-center")
    def notifications_center(self, request):
        filters = self._get_filters()
        data = self._cached(
            "notifications-center",
            lambda: self._build_notifications(request.user, filters),
            timeout=30,
        )
        return Response(data)

    @action(detail=False, methods=["get"], url_path="analytics-export")
    def analytics_export(self, request):
        if request.user.role not in ("teacher", "admin"):
            raise PermissionDenied("Faqat teacher/admin uchun.")

        filters = self._get_filters()
        data = self._build_analytics(filters)

        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="dashboard-analytics.csv"'

        writer = csv.writer(response)
        writer.writerow(["bucket", "attempts", "pass_rate", "avg_percent", "completions"])
        for row in data["series"]:
            writer.writerow(
                [
                    row["bucket"],
                    row["attempts"],
                    row["pass_rate"],
                    row["avg_percent"],
                    row["completions"],
                ]
            )
        return response
























































