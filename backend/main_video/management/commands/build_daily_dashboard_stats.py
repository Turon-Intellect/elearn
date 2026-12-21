from django.core.cache import cache
from django.core.management.base import BaseCommand
from django.db.models import Avg
from django.db.utils import OperationalError, ProgrammingError
from django.utils import timezone

from main_video.models import CategoryQuizAttempt, CourseProgress, QuizResult


class Command(BaseCommand):
    help = "Build daily dashboard aggregates and cache them."

    def handle(self, *args, **options):
        today = timezone.localdate()
        key = f"dashboard:daily:{today.isoformat()}"

        try:
            section_qs = QuizResult.objects.filter(finished_at__date=today)
            _ = section_qs.count()
        except (OperationalError, ProgrammingError):
            section_qs = QuizResult.objects.none()
        try:
            category_qs = CategoryQuizAttempt.objects.filter(finished_at__date=today)
            _ = category_qs.count()
        except (OperationalError, ProgrammingError):
            category_qs = CategoryQuizAttempt.objects.none()
        try:
            completed_qs = CourseProgress.objects.filter(
                is_completed=True,
                completed_at__date=today,
            )
            _ = completed_qs.count()
        except (OperationalError, ProgrammingError):
            completed_qs = CourseProgress.objects.none()

        section_attempts = section_qs.count()
        category_attempts = category_qs.count()
        section_passed = section_qs.filter(is_passed=True).count()
        category_passed = category_qs.filter(is_passed=True).count()

        total_attempts = section_attempts + category_attempts
        total_passed = section_passed + category_passed

        payload = {
            "date": today.isoformat(),
            "section_attempts": section_attempts,
            "category_attempts": category_attempts,
            "total_attempts": total_attempts,
            "pass_rate": round((total_passed / total_attempts) * 100, 2) if total_attempts else 0,
            "section_avg_percent": round(float(section_qs.aggregate(avg=Avg("percent"))["avg"] or 0), 2),
            "category_avg_percent": round(float(category_qs.aggregate(avg=Avg("percent"))["avg"] or 0), 2),
            "completed_courses": completed_qs.count(),
            "generated_at": timezone.now().isoformat(),
        }

        cache.set(key, payload, timeout=60 * 60 * 48)
        self.stdout.write(self.style.SUCCESS(f"Daily dashboard stats built: {key}"))
