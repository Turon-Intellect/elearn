from datetime import timedelta

from django.core.management.base import BaseCommand

from main_video.models import Users


def _is_first_course(kurs_value):
    text = (kurs_value or "").strip().lower()
    if not text:
        return False

    normalized = text.replace("_", " ").replace("-", " ")
    normalized = " ".join(normalized.split())
    return normalized.startswith("1")


class Command(BaseCommand):
    help = "1-kurs studentlarining date_of_birth sanasini 1 kunga oshiradi."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="DBga yozmaydi, faqat natijani ko'rsatadi")
        parser.add_argument("--hemis-id", help="Faqat bitta student bo'yicha ishlatish uchun")

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        hemis_id = (options.get("hemis_id") or "").strip()

        queryset = Users.objects.filter(role="student").exclude(date_of_birth__isnull=True).order_by("id")
        if hemis_id:
            queryset = queryset.filter(hemis_id=hemis_id)

        updated_count = 0
        skipped_count = 0

        for user in queryset.iterator():
            if not _is_first_course(user.kurs):
                skipped_count += 1
                continue

            old_date = user.date_of_birth
            new_date = old_date + timedelta(days=1)

            if not dry_run:
                user.date_of_birth = new_date
                user.save(update_fields=["date_of_birth"])

            updated_count += 1
            self.stdout.write(
                self.style.SUCCESS(
                    f"{user.hemis_id}: {old_date.isoformat()} -> {new_date.isoformat()}"
                )
            )

        summary = f"Tugadi. Yangilandi: {updated_count}. Skip: {skipped_count}."
        if dry_run:
            summary += " DRY-RUN: DBga yozilmadi."
        self.stdout.write(summary)
