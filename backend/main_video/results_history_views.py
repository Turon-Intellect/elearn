from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import CategoryQuizAttempt, QuizResult
from .serializers import (
    AttemptUserSerializer,
    CategoryQuizAttemptHistorySerializer,
    QuizResultHistorySerializer,
)


class ResultsHistoryViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _require_role(self, *roles):
        if self.request.user.role not in roles:
            raise PermissionDenied("Bu bo'limga sizda ruxsat yo'q.")

    def _int_param(self, name):
        value = self.request.query_params.get(name)
        if value in (None, ""):
            return None
        try:
            return int(value)
        except (TypeError, ValueError):
            raise ValidationError({name: "Butun son yuborilishi kerak."})

    def _filters(self):
        source = (self.request.query_params.get("source") or "all").strip().lower()
        if source not in {"all", "section", "category"}:
            raise ValidationError({"source": "Faqat all, section yoki category bo'lishi kerak."})

        return {
            "source": source,
            "course_id": self._int_param("course_id"),
            "section_id": self._int_param("section_id"),
            "quiz_id": self._int_param("quiz_id"),
            "category_id": self._int_param("category_id"),
            "category_quiz_id": self._int_param("category_quiz_id"),
            "student_id": self._int_param("student_id"),
            "group_id": self._int_param("group_id"),
            "teacher_id": self._int_param("teacher_id"),
        }

    def _teacher_data(self, user):
        return {
            "id": user.id,
            "hemis_id": user.hemis_id,
            "first_name": user.first_name,
            "last_name": user.last_name,
        }

    def _course_data(self, course):
        return {
            "id": course.id,
            "title": course.title,
            "teachers": [self._teacher_data(teacher) for teacher in course.teacher.all()],
        }

    def _category_data(self, category):
        if not category:
            return None
        return {
            "id": category.id,
            "title": category.title,
        }

    def _section_data(self, section):
        return {
            "id": section.id,
            "title": section.title,
            "order": section.order,
        }

    def _section_quiz_data(self, quiz):
        return {
            "id": quiz.id,
            "pass_percent": quiz.pass_percent,
            "time_limit": quiz.time_limit,
            "questions_count": quiz.questions_count,
        }

    def _category_quiz_data(self, quiz):
        return {
            "id": quiz.id,
            "title": quiz.title,
            "pass_percent": quiz.pass_percent,
            "time_limit_minutes": quiz.time_limit_minutes,
            "questions_count": quiz.questions_count,
            "teacher": self._teacher_data(quiz.teacher) if quiz.teacher else None,
        }

    def _section_results_qs(self):
        from intellect.legacy_access import scope_queryset
        return scope_queryset(QuizResult.objects.filter(quiz__section__isnull=False), self.request.user).select_related(
            "user",
            "user__group",
            "quiz",
            "quiz__section",
            "quiz__section__course",
            "quiz__section__course__category",
        ).prefetch_related("quiz__section__course__teacher")

    def _category_results_qs(self):
        from intellect.legacy_access import scope_queryset
        return scope_queryset(CategoryQuizAttempt.objects.all(), self.request.user).select_related(
            "user",
            "user__group",
            "quiz",
            "quiz__category",
            "quiz__teacher",
        )

    def _apply_section_filters(self, qs, filters, *, role_scope):
        if role_scope == "student":
            qs = qs.filter(user=self.request.user)
        elif role_scope == "teacher":
            qs = qs.filter(quiz__section__course__teacher=self.request.user)
        elif role_scope != "admin":
            raise ValidationError({"role_scope": "Noto'g'ri scope"})

        if filters["course_id"]:
            qs = qs.filter(quiz__section__course_id=filters["course_id"])
        if filters["section_id"]:
            qs = qs.filter(quiz__section_id=filters["section_id"])
        if filters["quiz_id"]:
            qs = qs.filter(quiz_id=filters["quiz_id"])
        if filters["category_id"]:
            qs = qs.filter(quiz__section__course__category_id=filters["category_id"])
        if filters["student_id"]:
            qs = qs.filter(user_id=filters["student_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if role_scope == "admin" and filters["teacher_id"]:
            qs = qs.filter(quiz__section__course__teacher__id=filters["teacher_id"]).distinct()

        return qs.order_by(
            "quiz__section__course__title",
            "quiz__section__order",
            "quiz__section__title",
            "user__first_name",
            "user__last_name",
            "-finished_at",
            "-created_at",
        )

    def _apply_category_filters(self, qs, filters, *, role_scope):
        if role_scope == "student":
            qs = qs.filter(user=self.request.user)
        elif role_scope == "teacher":
            qs = qs.filter(quiz__teacher=self.request.user)
        elif role_scope != "admin":
            raise ValidationError({"role_scope": "Noto'g'ri scope"})

        if filters["category_id"]:
            qs = qs.filter(quiz__category_id=filters["category_id"])
        if filters["category_quiz_id"]:
            qs = qs.filter(quiz_id=filters["category_quiz_id"])
        if filters["student_id"]:
            qs = qs.filter(user_id=filters["student_id"])
        if filters["group_id"]:
            qs = qs.filter(user__group_id=filters["group_id"])
        if role_scope == "admin" and filters["teacher_id"]:
            qs = qs.filter(quiz__teacher_id=filters["teacher_id"])

        return qs.order_by(
            "quiz__category__title",
            "quiz__title",
            "user__first_name",
            "user__last_name",
            "-finished_at",
            "-created_at",
        )

    def _student_section_results(self, qs):
        courses = {}

        for result in qs:
            quiz = result.quiz
            if not quiz.section_id:
                continue
            section = quiz.section
            course = section.course
            category = course.category
            attempt_data = QuizResultHistorySerializer(result).data
            latest_attempt_at = result.finished_at or result.created_at

            course_entry = courses.setdefault(
                course.id,
                {
                    "course": self._course_data(course),
                    "category": self._category_data(category),
                    "attempts_count": 0,
                    "sections": {},
                },
            )
            course_entry["attempts_count"] += 1

            section_entry = course_entry["sections"].setdefault(
                section.id,
                {
                    "section": self._section_data(section),
                    "quiz": self._section_quiz_data(quiz),
                    "attempts_count": 0,
                    "best_percent": 0.0,
                    "latest_attempt_at": None,
                    "attempts": [],
                },
            )
            section_entry["attempts_count"] += 1
            section_entry["best_percent"] = max(section_entry["best_percent"], float(result.percent or 0))
            if section_entry["latest_attempt_at"] is None or latest_attempt_at > section_entry["latest_attempt_at"]:
                section_entry["latest_attempt_at"] = latest_attempt_at
            section_entry["attempts"].append(attempt_data)

        data = []
        for course_entry in courses.values():
            course_entry["sections"] = list(course_entry["sections"].values())
            data.append(course_entry)
        return data

    def _teacher_like_section_results(self, qs):
        courses = {}

        for result in qs:
            quiz = result.quiz
            if not quiz.section_id:
                continue
            section = quiz.section
            course = section.course
            category = course.category
            student = result.user
            attempt_data = QuizResultHistorySerializer(result).data
            latest_attempt_at = result.finished_at or result.created_at

            course_entry = courses.setdefault(
                course.id,
                {
                    "course": self._course_data(course),
                    "category": self._category_data(category),
                    "students_count": 0,
                    "attempts_count": 0,
                    "sections": {},
                    "_student_ids": set(),
                },
            )
            course_entry["attempts_count"] += 1
            course_entry["_student_ids"].add(student.id)

            section_entry = course_entry["sections"].setdefault(
                section.id,
                {
                    "section": self._section_data(section),
                    "quiz": self._section_quiz_data(quiz),
                    "students_count": 0,
                    "attempts_count": 0,
                    "students": {},
                    "_student_ids": set(),
                },
            )
            section_entry["attempts_count"] += 1
            section_entry["_student_ids"].add(student.id)

            student_entry = section_entry["students"].setdefault(
                student.id,
                {
                    "student": AttemptUserSerializer(student).data,
                    "attempts_count": 0,
                    "best_percent": 0.0,
                    "latest_attempt_at": None,
                    "attempts": [],
                },
            )
            student_entry["attempts_count"] += 1
            student_entry["best_percent"] = max(student_entry["best_percent"], float(result.percent or 0))
            if student_entry["latest_attempt_at"] is None or latest_attempt_at > student_entry["latest_attempt_at"]:
                student_entry["latest_attempt_at"] = latest_attempt_at
            student_entry["attempts"].append(attempt_data)

        data = []
        for course_entry in courses.values():
            course_entry["students_count"] = len(course_entry.pop("_student_ids"))
            sections = []
            for section_entry in course_entry["sections"].values():
                section_entry["students_count"] = len(section_entry.pop("_student_ids"))
                section_entry["students"] = list(section_entry["students"].values())
                sections.append(section_entry)
            course_entry["sections"] = sections
            data.append(course_entry)
        return data

    def _student_category_results(self, qs):
        categories = {}

        for attempt in qs:
            quiz = attempt.quiz
            category = quiz.category
            attempt_data = CategoryQuizAttemptHistorySerializer(attempt).data
            latest_attempt_at = attempt.finished_at or attempt.created_at

            category_entry = categories.setdefault(
                category.id,
                {
                    "category": self._category_data(category),
                    "attempts_count": 0,
                    "quizzes": {},
                },
            )
            category_entry["attempts_count"] += 1

            quiz_entry = category_entry["quizzes"].setdefault(
                quiz.id,
                {
                    "quiz": self._category_quiz_data(quiz),
                    "attempts_count": 0,
                    "best_percent": 0.0,
                    "latest_attempt_at": None,
                    "attempts": [],
                },
            )
            quiz_entry["attempts_count"] += 1
            quiz_entry["best_percent"] = max(quiz_entry["best_percent"], float(attempt.percent or 0))
            if quiz_entry["latest_attempt_at"] is None or latest_attempt_at > quiz_entry["latest_attempt_at"]:
                quiz_entry["latest_attempt_at"] = latest_attempt_at
            quiz_entry["attempts"].append(attempt_data)

        data = []
        for category_entry in categories.values():
            category_entry["quizzes"] = list(category_entry["quizzes"].values())
            data.append(category_entry)
        return data

    def _teacher_like_category_results(self, qs):
        categories = {}

        for attempt in qs:
            quiz = attempt.quiz
            category = quiz.category
            student = attempt.user
            attempt_data = CategoryQuizAttemptHistorySerializer(attempt).data
            latest_attempt_at = attempt.finished_at or attempt.created_at

            category_entry = categories.setdefault(
                category.id,
                {
                    "category": self._category_data(category),
                    "students_count": 0,
                    "attempts_count": 0,
                    "quizzes": {},
                    "_student_ids": set(),
                },
            )
            category_entry["attempts_count"] += 1
            category_entry["_student_ids"].add(student.id)

            quiz_entry = category_entry["quizzes"].setdefault(
                quiz.id,
                {
                    "quiz": self._category_quiz_data(quiz),
                    "students_count": 0,
                    "attempts_count": 0,
                    "students": {},
                    "_student_ids": set(),
                },
            )
            quiz_entry["attempts_count"] += 1
            quiz_entry["_student_ids"].add(student.id)

            student_entry = quiz_entry["students"].setdefault(
                student.id,
                {
                    "student": AttemptUserSerializer(student).data,
                    "attempts_count": 0,
                    "best_percent": 0.0,
                    "latest_attempt_at": None,
                    "attempts": [],
                },
            )
            student_entry["attempts_count"] += 1
            student_entry["best_percent"] = max(student_entry["best_percent"], float(attempt.percent or 0))
            if student_entry["latest_attempt_at"] is None or latest_attempt_at > student_entry["latest_attempt_at"]:
                student_entry["latest_attempt_at"] = latest_attempt_at
            student_entry["attempts"].append(attempt_data)

        data = []
        for category_entry in categories.values():
            category_entry["students_count"] = len(category_entry.pop("_student_ids"))
            quizzes = []
            for quiz_entry in category_entry["quizzes"].values():
                quiz_entry["students_count"] = len(quiz_entry.pop("_student_ids"))
                quiz_entry["students"] = list(quiz_entry["students"].values())
                quizzes.append(quiz_entry)
            category_entry["quizzes"] = quizzes
            data.append(category_entry)
        return data

    def _response(self, *, scope, filters, role_scope):
        section_qs = self._apply_section_filters(self._section_results_qs(), filters, role_scope=role_scope)
        category_qs = self._apply_category_filters(self._category_results_qs(), filters, role_scope=role_scope)

        section_results = []
        category_results = []

        if filters["source"] in {"all", "section"}:
            if role_scope == "student":
                section_results = self._student_section_results(section_qs)
            else:
                section_results = self._teacher_like_section_results(section_qs)

        if filters["source"] in {"all", "category"}:
            if role_scope == "student":
                category_results = self._student_category_results(category_qs)
            else:
                category_results = self._teacher_like_category_results(category_qs)

        return Response(
            {
                "scope": scope,
                "filters": filters,
                "section_attempts_count": section_qs.count() if filters["source"] in {"all", "section"} else 0,
                "category_attempts_count": category_qs.count() if filters["source"] in {"all", "category"} else 0,
                "section_results": section_results,
                "category_results": category_results,
            }
        )

    @action(detail=False, methods=["get"])
    def student(self, request):
        self._require_role("student")
        filters = self._filters()
        return self._response(scope="student", filters=filters, role_scope="student")

    @action(detail=False, methods=["get"])
    def teacher(self, request):
        self._require_role("teacher")
        filters = self._filters()
        return self._response(scope="teacher", filters=filters, role_scope="teacher")

    @action(detail=False, methods=["get"])
    def admin(self, request):
        self._require_role("admin")
        filters = self._filters()
        return self._response(scope="admin", filters=filters, role_scope="admin")
