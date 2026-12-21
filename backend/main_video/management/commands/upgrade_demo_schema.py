"""Add explicitly supported demo columns without rebuilding/deleting tables."""
from datetime import datetime
from pathlib import Path
import sqlite3
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

class Command(BaseCommand):
    help = "Idempotently add lesson link/filename columns to the existing SQLite demo."

    def handle(self, *args, **options):
        if not getattr(settings, "DEMO_MODE", False) or connection.vendor != "sqlite":
            raise CommandError("Bu buyruq faqat lokal SQLite demo uchun. Production uchun migrate ishlating.")
        table = "main_video_lessonresource"
        if table not in connection.introspection.table_names():
            return
        with connection.cursor() as cursor:
            columns = {column.name for column in connection.introspection.get_table_description(cursor, table)}
        required = {"external_url": "varchar(2048)", "original_filename": "varchar(255)"}
        missing = {name: sql_type for name, sql_type in required.items() if name not in columns}
        from main_video.models import VideoPlaybackState
        needs_playback = VideoPlaybackState._meta.db_table not in connection.introspection.table_names()
        if not missing and not needs_playback:
            self.stdout.write("Demo materiallar sxemasi tayyor.")
            return
        db_path = str(settings.DATABASES["default"]["NAME"])
        if db_path != ":memory:" and not db_path.startswith("file:memory"):
            backup = Path(settings.BASE_DIR) / "storage" / f"demo-before-learning-schema-{datetime.now():%Y%m%d-%H%M%S-%f}.sqlite3"
            backup.parent.mkdir(parents=True, exist_ok=True)
            connection.ensure_connection()
            with sqlite3.connect(backup) as destination:
                connection.connection.backup(destination)
            self.stdout.write(f"Backup: {backup}")
        quote = connection.ops.quote_name
        with transaction.atomic(), connection.cursor() as cursor:
            for name, sql_type in missing.items():
                cursor.execute(f"ALTER TABLE {quote(table)} ADD COLUMN {quote(name)} {sql_type} NOT NULL DEFAULT ''")
        if needs_playback:
            with connection.schema_editor() as editor:
                editor.create_model(VideoPlaybackState)
            self.stdout.write("Video ko‘rish checkpoint jadvali qo‘shildi.")
        if missing:
            self.stdout.write(self.style.SUCCESS("Qo‘shildi: " + ", ".join(missing)))
