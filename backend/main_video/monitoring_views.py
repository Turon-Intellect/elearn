from collections import defaultdict
from datetime import timedelta

from django.db.models import Avg, Count, Max, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (
    ActivityEvent,
    CategoryQuizAttempt,
    Comment,
    Course,
    LivePresence,
    QuizResult,
    Users,
    VideoRating,
)
from .monitoring_serializers import (
    ActivityEventReadSerializer,
    ActivityEventWriteSerializer,
    ActivityHeartbeatSerializer,
    LivePresenceSerializer,
)
from .monitoring_services import (
    build_recent_actions,
    live_presence_queryset,
    mark_presence_offline,
    record_activity,
)


def _iso(dt):
    return dt.isoformat() if dt else None


class MonitoringViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def _is_admin(self, user):
        return getattr(user, "role", None) == "admin"

    def _is_teacher(self, user):
        return getattr(user, "role", None) == "teacher"

    def _teacher_course_filter(self, prefix, user):
        return (
            Q(**{f"{prefix}__teacher": user})
            if prefix
            else Q(teacher=user)
        )

    def _scoped_presence_qs(self, user):
        qs = live_presence_queryset().filter(user__role="student")
        if self._is_admin(user):
            return qs
        if self._is_teacher(user):
            return qs.filter(
                Q(course__teacher=user)
                | Q(section__course__teacher=user)
                | Q(video__section__course__teacher=user)
                | Q(section_quiz__section__course__teacher=user)
                | Q(category_quiz__teacher=user)
            ).distinct()
        return qs.filter(user=user)

    def _scoped_event_qs(self, user):
        qs = ActivityEvent.objects.select_related(
            "user",
            "user__group",
            "course",
            "section",
            "video",
            "section_quiz",
            "section_quiz__section",
            "category_quiz",
        ).filter(user__role="student")
        if self._is_admin(user):
            return qs
        if self._is_teacher(user):
            return qs.filter(
                Q(course__teacher=user)
                | Q(section__course__teacher=user)
                | Q(video__section__course__teacher=user)
                | Q(section_quiz__section__course__teacher=user)
                | Q(category_quiz__teacher=user)
            ).distinct()
        return qs.filter(user=user)

    def _require_admin(self, user):
        if not self._is_admin(user):
            return Response({"detail": "Faqat admin uchun."}, status=status.HTTP_403_FORBIDDEN)
        return None

    def _require_teacher_or_admin(self, user):
        if not (self._is_admin(user) or self._is_teacher(user)):
            return Response({"detail": "Faqat teacher/admin uchun."}, status=status.HTTP_403_FORBIDDEN)
        return None

    def _active_students_last_60m(self, user):
        cutoff = timezone.now() - timedelta(minutes=60)
        presence_count = self._scoped_presence_qs(user).filter(last_seen_at__gte=cutoff).values("user_id").distinct().count()
        event_count = self._scoped_event_qs(user).filter(created_at__gte=cutoff).values("user_id").distinct().count()
        return max(presence_count, event_count)

    def _multi_tab_students(self, user, limit=20):
        qs = self._scoped_presence_qs(user).values(
            "user_id",
            "user__hemis_id",
            "user__first_name",
            "user__last_name",
            "user__group_id",
            "user__group__name",
        ).annotate(
            open_tabs=Count("id"),
            latest_seen=Max("last_seen_at"),
        ).filter(
            open_tabs__gt=1
        ).order_by("-open_tabs", "-latest_seen")

        return [
            {
                "user_id": row["user_id"],
                "hemis_id": row["user__hemis_id"],
                "student_name": (
                    f"{(row['user__first_name'] or '').strip()} {(row['user__last_name'] or '').strip()}"
                ).strip() or row["user__hemis_id"],
                "group": {
                    "id": row["user__group_id"],
                    "name": row["user__group__name"],
                } if row["user__group_id"] else None,
                "open_tabs": row["open_tabs"],
                "latest_seen": _iso(row["latest_seen"]),
            }
            for row in qs[:limit]
        ]

    def _video_dropoffs(self, user, limit=10):
        events = self._scoped_event_qs(user)
        open_rows = events.filter(event_type="video_open").values(
            "video_id", "video__title", "course_id", "course__title"
        ).annotate(opens=Count("id"))
        finish_rows = events.filter(event_type="video_finish").values("video_id").annotate(finishes=Count("id"))
        finish_map = {row["video_id"]: row["finishes"] for row in finish_rows}

        results = []
        for row in open_rows:
            opens = row["opens"]
            finishes = finish_map.get(row["video_id"], 0)
            abandons = max(opens - finishes, 0)
            results.append(
                {
                    "video_id": row["video_id"],
                    "video_title": row["video__title"],
                    "course_id": row["course_id"],
                    "course_title": row["course__title"],
                    "opens": opens,
                    "finishes": finishes,
                    "abandons": abandons,
                    "dropoff_rate": round((abandons / opens) * 100, 2) if opens else 0,
                }
            )

        results.sort(key=lambda item: (item["dropoff_rate"], item["abandons"], item["opens"]), reverse=True)
        return results[:limit]

    def _quiz_failures(self, user, limit=10):
        section_qs = QuizResult.objects.select_related("quiz", "quiz__section", "quiz__section__course")
        category_qs = CategoryQuizAttempt.objects.select_related("quiz")

        if self._is_teacher(user):
            section_qs = section_qs.filter(quiz__section__course__teacher=user)
            category_qs = category_qs.filter(quiz__teacher=user)

        section_rows = section_qs.values(
            "quiz_id",
            "quiz__section__title",
            "quiz__section__course__title",
        ).annotate(
            attempts=Count("id"),
            failed=Count("id", filter=Q(is_passed=False)),
            avg_percent=Avg("percent"),
        )

        category_rows = category_qs.values(
            "quiz_id",
            "quiz__title",
        ).annotate(
            attempts=Count("id"),
            failed=Count("id", filter=Q(is_passed=False)),
            avg_percent=Avg("percent"),
        )

        results = [
            {
                "type": "section_quiz",
                "quiz_id": row["quiz_id"],
                "title": row["quiz__section__title"],
                "course_title": row["quiz__section__course__title"],
                "attempts": row["attempts"],
                "failed": row["failed"],
                "failure_rate": round((row["failed"] / row["attempts"]) * 100, 2) if row["attempts"] else 0,
                "avg_percent": round(float(row["avg_percent"] or 0), 2),
            }
            for row in section_rows
        ] + [
            {
                "type": "category_quiz",
                "quiz_id": row["quiz_id"],
                "title": row["quiz__title"],
                "course_title": None,
                "attempts": row["attempts"],
                "failed": row["failed"],
                "failure_rate": round((row["failed"] / row["attempts"]) * 100, 2) if row["attempts"] else 0,
                "avg_percent": round(float(row["avg_percent"] or 0), 2),
            }
            for row in category_rows
        ]

        results.sort(key=lambda item: (item["failure_rate"], item["failed"], item["attempts"]), reverse=True)
        return results[:limit]

    def _recent_comments(self, user, limit=10):
        qs = Comment.objects.select_related(
            "user",
            "user__group",
            "video",
            "video__section",
            "video__section__course",
        )
        if self._is_teacher(user):
            qs = qs.filter(video__section__course__teacher=user).distinct()

        return [
            {
                "comment_id": comment.id,
                "comment": comment.comment,
                "created_at": _iso(comment.created_at),
                "video_id": comment.video_id,
                "video_title": comment.video.title,
                "section_id": comment.video.section_id,
                "section_title": comment.video.section.title,
                "course_id": comment.video.section.course_id,
                "course_title": comment.video.section.course.title,
                "actor": {
                    "id": comment.user_id,
                    "hemis_id": comment.user.hemis_id,
                    "first_name": comment.user.first_name,
                    "last_name": comment.user.last_name,
                    "group_id": comment.user.group_id,
                    "group_name": comment.user.group.name if comment.user.group else None,
                },
            }
            for comment in qs.order_by("-created_at")[:limit]
        ]

    def _course_insights(self, user, limit=10):
        events = self._scoped_event_qs(user).filter(event_type="course_open", course_id__isnull=False)
        rows = events.values("course_id", "course__title").annotate(
            views_count=Count("id"),
            unique_students=Count("user_id", distinct=True),
            last_activity=Max("created_at"),
        ).order_by("-views_count", "-last_activity")

        course_ids = [row["course_id"] for row in rows[:limit]]
        rating_rows = VideoRating.objects.filter(video__section__course_id__in=course_ids).values(
            "video__section__course_id"
        ).annotate(avg_rating=Avg("rating"), ratings_count=Count("id"))
        rating_map = {row["video__section__course_id"]: row for row in rating_rows}

        latest_comments = defaultdict(list)
        for comment in Comment.objects.select_related("user", "video", "video__section__course").filter(
            video__section__course_id__in=course_ids
        ).order_by("-created_at")[:100]:
            cid = comment.video.section.course_id
            if len(latest_comments[cid]) >= 3:
                continue
            latest_comments[cid].append(
                {
                    "comment_id": comment.id,
                    "video_id": comment.video_id,
                    "video_title": comment.video.title,
                    "user_id": comment.user_id,
                    "user_name": comment.user.get_full_name() or comment.user.hemis_id,
                    "comment": comment.comment,
                    "created_at": _iso(comment.created_at),
                }
            )

        return [
            {
                "course_id": row["course_id"],
                "course_title": row["course__title"],
                "views_count": row["views_count"],
                "unique_students": row["unique_students"],
                "last_activity": _iso(row["last_activity"]),
                "avg_rating": round(float(rating_map.get(row["course_id"], {}).get("avg_rating") or 0), 2),
                "ratings_count": rating_map.get(row["course_id"], {}).get("ratings_count", 0),
                "latest_comments": latest_comments.get(row["course_id"], []),
            }
            for row in rows[:limit]
        ]

    @action(detail=False, methods=["post"], url_path="heartbeat")
    def heartbeat(self, request):
        serializer = ActivityHeartbeatSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        _, presence = record_activity(request.user, "heartbeat", serializer.validated_data)
        return Response({"success": True, "presence": LivePresenceSerializer(presence).data}, status=200)

    @action(detail=False, methods=["post"], url_path="event")
    def event(self, request):
        serializer = ActivityEventWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event, presence = record_activity(
            request.user,
            serializer.validated_data["event_type"],
            serializer.validated_data,
        )
        return Response(
            {
                "success": True,
                "event": ActivityEventReadSerializer(event).data,
                "presence": LivePresenceSerializer(presence).data if presence else None,
            },
            status=201,
        )

    @action(detail=False, methods=["post"], url_path="disconnect")
    def disconnect(self, request):
        client_session_id = request.data.get("client_session_id", "")
        tab_id = request.data.get("tab_id", "")
        mark_presence_offline(request.user, client_session_id=client_session_id, tab_id=tab_id)
        record_activity(
            request.user,
            "disconnect",
            {
                "client_session_id": client_session_id,
                "tab_id": tab_id,
                "status": "offline",
                "source": "frontend",
            },
            emit_presence=False,
        )
        return Response({"success": True}, status=200)

    @action(detail=False, methods=["get"], url_path="admin-overview")
    def admin_overview(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error

        presences = self._scoped_presence_qs(request.user)
        return Response(
            {
                "active_students_last_60_minutes": self._active_students_last_60m(request.user),
                "currently_online_students": presences.values("user_id").distinct().count(),
                "currently_watching_videos": presences.filter(activity_type="video").count(),
                "currently_in_quizzes": presences.filter(activity_type="quiz").count(),
                "multi_tab_students": self._multi_tab_students(request.user),
                "most_abandoned_videos": self._video_dropoffs(request.user),
                "most_failed_quizzes": self._quiz_failures(request.user),
                "top_courses": self._course_insights(request.user),
                "recent_comments": self._recent_comments(request.user),
                "live_feed": ActivityEventReadSerializer(self._scoped_event_qs(request.user)[:20], many=True).data,
            }
        )

    @action(detail=False, methods=["get"], url_path="admin-live-users")
    def admin_live_users(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        qs = self._scoped_presence_qs(request.user)
        return Response({"count": qs.count(), "results": LivePresenceSerializer(qs, many=True).data})

    @action(detail=False, methods=["get"], url_path="admin-live-map")
    def admin_live_map(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        qs = self._scoped_presence_qs(request.user)
        grouped = defaultdict(list)
        for item in LivePresenceSerializer(qs, many=True).data:
            grouped[item["activity_type"]].append(item)
        return Response({"groups": grouped, "count": qs.count()})

    @action(detail=False, methods=["get"], url_path="admin-student-history")
    def admin_student_history(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        user_id = request.query_params.get("user_id")
        if not user_id:
            return Response({"detail": "user_id kerak."}, status=400)
        try:
            user_id = int(user_id)
        except ValueError:
            return Response({"detail": "user_id noto'g'ri."}, status=400)

        student = Users.objects.filter(id=user_id, role="student").first()
        if not student:
            return Response({"detail": "Student topilmadi."}, status=404)

        current_presence = self._scoped_presence_qs(request.user).filter(user_id=user_id)
        return Response(
            {
                "user_id": user_id,
                "current_activity": LivePresenceSerializer(current_presence, many=True).data,
                "recent_actions": build_recent_actions(student, limit=10),
            }
        )

    @action(detail=False, methods=["get"], url_path="admin-course-insights")
    def admin_course_insights(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        return Response({"results": self._course_insights(request.user, limit=20)})

    @action(detail=False, methods=["get"], url_path="admin-video-dropoffs")
    def admin_video_dropoffs(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        return Response({"results": self._video_dropoffs(request.user, limit=20)})

    @action(detail=False, methods=["get"], url_path="admin-quiz-failures")
    def admin_quiz_failures(self, request):
        permission_error = self._require_admin(request.user)
        if permission_error:
            return permission_error
        return Response({"results": self._quiz_failures(request.user, limit=20)})

    @action(detail=False, methods=["get"], url_path="teacher-overview")
    def teacher_overview(self, request):
        permission_error = self._require_teacher_or_admin(request.user)
        if permission_error:
            return permission_error
        presences = self._scoped_presence_qs(request.user)
        return Response(
            {
                "currently_online_students": presences.values("user_id").distinct().count(),
                "currently_watching_videos": presences.filter(activity_type="video").count(),
                "currently_in_quizzes": presences.filter(activity_type="quiz").count(),
                "most_abandoned_videos": self._video_dropoffs(request.user),
                "most_failed_quizzes": self._quiz_failures(request.user),
                "top_courses": self._course_insights(request.user),
                "recent_comments": self._recent_comments(request.user),
            }
        )

    @action(detail=False, methods=["get"], url_path="teacher-live-students")
    def teacher_live_students(self, request):
        permission_error = self._require_teacher_or_admin(request.user)
        if permission_error:
            return permission_error
        qs = self._scoped_presence_qs(request.user)
        return Response({"count": qs.count(), "results": LivePresenceSerializer(qs, many=True).data})
