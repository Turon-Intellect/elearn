from datetime import timedelta
from django.core.management.base import BaseCommand
from django.db import transaction
from intellect.models import ProctoringEvent
from intellect.audit import audit

class Command(BaseCommand):
    help = "Consolidate near-identical pending browser reports without deleting history."
    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true")
    def handle(self, *args, **options):
        candidates, previous = [], {}
        rows = ProctoringEvent.objects.filter(source="browser", duplicate_of=None, review_status="pending", review_note="").order_by("exam_id", "received_at", "id")
        for row in rows:
            key = (row.exam_id, row.event_type)
            canonical = previous.get(key)
            if canonical and row.received_at - canonical.received_at <= timedelta(seconds=2):
                candidates.append((canonical.pk, row.pk))
            else:
                previous[key] = row
        self.stdout.write(f"Birlashtirilishi mumkin bo‘lgan takrorlar: {len(candidates)}")
        if not options["apply"]:
            self.stdout.write("Yozuvlar o‘zgarmadi. Qo‘llash uchun --apply.")
            return
        with transaction.atomic():
            for canonical_id, duplicate_id in candidates:
                canonical = ProctoringEvent.objects.select_for_update().get(pk=canonical_id)
                duplicate = ProctoringEvent.objects.select_for_update().get(pk=duplicate_id)
                if duplicate.duplicate_of_id or canonical.review_status != "pending" or duplicate.review_status != "pending":
                    continue
                duplicate.duplicate_of = canonical
                duplicate.save(update_fields=["duplicate_of"])
                canonical.occurrences += duplicate.occurrences
                canonical.last_received_at = max(canonical.last_received_at or canonical.received_at, duplicate.last_received_at or duplicate.received_at)
                canonical.save(update_fields=["occurrences", "last_received_at"])
                audit(None, "proctor.duplicate_consolidated", canonical, duplicate_id=duplicate.pk)
