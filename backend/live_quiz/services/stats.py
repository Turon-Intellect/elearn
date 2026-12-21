import logging

from django.db import transaction
from django.db.models import F
from django.db.utils import OperationalError, ProgrammingError

from live_quiz.models import (
    LiveQuiz,
    LiveQuizCategoryStat,
    LiveQuizGlobalStat,
    LiveQuizTeacherStat,
)


logger = logging.getLogger(__name__)


def _empty_snapshot(*, active_sessions=0):
    return {
        "teachers_created_count": 0,
        "total_quizzes_created": 0,
        "total_sessions_launched": 0,
        "total_participant_joins": 0,
        "active_sessions": int(active_sessions or 0),
        "category_usage": [],
    }


def _stats_tables_ready():
    try:
        LiveQuizGlobalStat.objects.exists()
        LiveQuizTeacherStat.objects.exists()
        LiveQuizCategoryStat.objects.exists()
        return True
    except (OperationalError, ProgrammingError):
        return False


def _global_stat():
    if not _stats_tables_ready():
        return None

    try:
        stat, _ = LiveQuizGlobalStat.objects.get_or_create(singleton_key="global")
        return stat
    except (OperationalError, ProgrammingError):
        logger.warning("Live quiz stats tables mavjud emas yoki tayyor emas.")
        return None


@transaction.atomic
def record_quiz_created(quiz: LiveQuiz):
    if not _global_stat():
        return

    try:
        LiveQuizGlobalStat.objects.filter(singleton_key="global").update(
            total_quizzes_created=F("total_quizzes_created") + 1,
        )

        teacher_stat, _ = LiveQuizTeacherStat.objects.get_or_create(teacher=quiz.teacher)
        LiveQuizTeacherStat.objects.filter(pk=teacher_stat.pk).update(
            quizzes_created=F("quizzes_created") + 1,
        )

        category_stat, _ = LiveQuizCategoryStat.objects.get_or_create(category=quiz.category)
        LiveQuizCategoryStat.objects.filter(pk=category_stat.pk).update(
            quizzes_created=F("quizzes_created") + 1,
        )
    except (OperationalError, ProgrammingError):
        logger.warning("Live quiz stats yozuvi saqlanmadi: stats table mavjud emas.")


@transaction.atomic
def record_session_launched(quiz: LiveQuiz):
    if not _global_stat():
        return

    try:
        LiveQuizGlobalStat.objects.filter(singleton_key="global").update(
            total_sessions_launched=F("total_sessions_launched") + 1,
        )
        LiveQuiz.objects.filter(pk=quiz.pk).update(launches_count=F("launches_count") + 1)

        teacher_stat, _ = LiveQuizTeacherStat.objects.get_or_create(teacher=quiz.teacher)
        LiveQuizTeacherStat.objects.filter(pk=teacher_stat.pk).update(
            sessions_launched=F("sessions_launched") + 1,
        )

        category_stat, _ = LiveQuizCategoryStat.objects.get_or_create(category=quiz.category)
        LiveQuizCategoryStat.objects.filter(pk=category_stat.pk).update(
            sessions_launched=F("sessions_launched") + 1,
        )
    except (OperationalError, ProgrammingError):
        logger.warning("Live quiz session statistikasi saqlanmadi: stats table mavjud emas.")


@transaction.atomic
def record_participant_join(quiz: LiveQuiz):
    if not _global_stat():
        return

    try:
        LiveQuizGlobalStat.objects.filter(singleton_key="global").update(
            total_participant_joins=F("total_participant_joins") + 1,
        )

        teacher_stat, _ = LiveQuizTeacherStat.objects.get_or_create(teacher=quiz.teacher)
        LiveQuizTeacherStat.objects.filter(pk=teacher_stat.pk).update(
            participant_joins=F("participant_joins") + 1,
        )

        category_stat, _ = LiveQuizCategoryStat.objects.get_or_create(category=quiz.category)
        LiveQuizCategoryStat.objects.filter(pk=category_stat.pk).update(
            participant_joins=F("participant_joins") + 1,
        )
    except (OperationalError, ProgrammingError):
        logger.warning("Live quiz join statistikasi saqlanmadi: stats table mavjud emas.")


def build_stats_snapshot(*, active_sessions=0):
    global_stat = _global_stat()
    if global_stat is None:
        return _empty_snapshot(active_sessions=active_sessions)

    try:
        category_usage = list(
            LiveQuizCategoryStat.objects.select_related("category").order_by("-sessions_launched", "-participant_joins")[:10]
        )

        return {
            "teachers_created_count": LiveQuizTeacherStat.objects.filter(quizzes_created__gt=0).count(),
            "total_quizzes_created": global_stat.total_quizzes_created,
            "total_sessions_launched": global_stat.total_sessions_launched,
            "total_participant_joins": global_stat.total_participant_joins,
            "active_sessions": int(active_sessions or 0),
            "category_usage": [
                {
                    "category_id": item.category_id,
                    "subject_name": item.category.title,
                    "quizzes_created": item.quizzes_created,
                    "sessions_launched": item.sessions_launched,
                    "participant_joins": item.participant_joins,
                }
                for item in category_usage
            ],
        }
    except (OperationalError, ProgrammingError):
        logger.warning("Live quiz stats snapshot qurilmadi: stats table mavjud emas.")
        return _empty_snapshot(active_sessions=active_sessions)
