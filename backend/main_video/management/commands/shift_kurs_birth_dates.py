import re
from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from main_video.models import Users


KURS_NUMBER_RE = re.compile(r"\d+")


class Command(BaseCommand):
    help = "Shift birth_date by a number of days for users whose kurs matches the provided value."

    def add_arguments(self, parser):
        parser.add_argument(
            "--kurs",
            default="1",
            help="Target kurs value. Default: 1",
        )
        parser.add_argument(
            "--days",
            type=int,
            default=1,
            help="How many days to add to birth_date. Default: 1",
        )
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Persist the updates. Without this flag the command only previews changes.",
        )

    def _normalize_kurs(self, value):
        if value is None:
            return None
        match = KURS_NUMBER_RE.search(str(value).strip())
        if not match:
            return None
        return match.group(0)

    def handle(self, *args, **options):
        target_kurs = self._normalize_kurs(options["kurs"])
        if not target_kurs:
            raise CommandError("`--kurs` qiymati noto'g'ri. Masalan: --kurs 1")

        days = options["days"]
        candidates = (
            Users.objects.exclude(kurs__isnull=True)
            .exclude(birth_date__isnull=True)
            .order_by("id")
        )

        matched_users = [
            user for user in candidates.iterator() if self._normalize_kurs(user.kurs) == target_kurs
        ]

        if not matched_users:
            self.stdout.write(self.style.WARNING(f"Kurs={target_kurs} uchun mos user topilmadi."))
            return

        self.stdout.write(
            f"Kurs={target_kurs} bo'yicha {len(matched_users)} ta user topildi. "
            f"Birth date {days} kunga siljiydi."
        )

        preview_count = min(len(matched_users), 10)
        for user in matched_users[:preview_count]:
            new_birth_date = user.birth_date + timedelta(days=days)
            self.stdout.write(
                f"- id={user.id}, hemis_id={user.hemis_id}, "
                f"{user.birth_date.isoformat()} -> {new_birth_date.isoformat()}"
            )

        if len(matched_users) > preview_count:
            self.stdout.write(f"... yana {len(matched_users) - preview_count} ta user bor.")

        if not options["apply"]:
            self.stdout.write(
                self.style.WARNING(
                    "Dry-run rejimida ishladi. Real saqlash uchun `--apply` bilan qayta ishga tushiring."
                )
            )
            return

        for user in matched_users:
            user.birth_date = user.birth_date + timedelta(days=days)

        with transaction.atomic():
            Users.objects.bulk_update(matched_users, ["birth_date"], batch_size=500)

        self.stdout.write(
            self.style.SUCCESS(
                f"{len(matched_users)} ta userning birth_date maydoni {days} kunga yangilandi."
            )
        )
