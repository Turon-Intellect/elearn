from django.core.management.base import BaseCommand
from django.utils import timezone
from intellect.models import ProctorEvidence
from intellect.proctor_camera import purge_expired_evidence, purge_orphaned_frames

class Command(BaseCommand):
    help = "Delete expired proctor camera frames; keep event and decision metadata."
    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
    def handle(self, *args, **options):
        count = ProctorEvidence.objects.filter(expires_at__lte=timezone.now(), purged_at=None).count()
        if options["dry_run"]:
            self.stdout.write(f"Muddati tugagan kadrlar: {count}")
            return
        removed = 0
        while True:
            batch = purge_expired_evidence(limit=100)
            removed += batch
            if batch < 100:
                break
        orphaned = purge_orphaned_frames()
        self.stdout.write(self.style.SUCCESS(f"O‘chirildi: {removed} kadr, {orphaned} yetim fayl. Hodisa va qarorlar saqlandi."))
