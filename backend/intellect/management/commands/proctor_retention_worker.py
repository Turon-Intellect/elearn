import time
from django.core.management.base import BaseCommand
from django.db import close_old_connections
from intellect.proctor_camera import purge_expired_evidence, purge_orphaned_frames

class Command(BaseCommand):
    help = "Run the proctor evidence retention job while the application is running."
    def add_arguments(self, parser):
        parser.add_argument("--interval", type=int, default=30)
        parser.add_argument("--once", action="store_true")
    def handle(self, *args, **options):
        interval = max(5, min(60, options["interval"]))
        self.stdout.write("Proktor kadrlarini retention nazorati boshlandi.")
        try:
            while True:
                removed = purge_expired_evidence(limit=100)
                removed += purge_orphaned_frames()
                if removed:
                    self.stdout.write(f"Retention: {removed} kadr o‘chirildi.")
                close_old_connections()
                if options["once"]:
                    return
                time.sleep(interval)
        except KeyboardInterrupt:
            self.stdout.write("Retention nazorati to‘xtadi.")
