"""Initialize the local presentation database, optionally from a local SQL backup.

Only COPY data is parsed; SQL from the backup is never executed. PostgreSQL is
not needed at runtime. Re-running without --sql preserves all uploaded content.
"""

import json
import re
import shutil
from pathlib import Path

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone


def decode_copy(value):
    if value == r"\N":
        return None
    escapes = {"b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t", "v": "\v", "\\": "\\"}
    return re.sub(r"\\([bfnrtv\\])", lambda match: escapes[match[1]], value)


def read_copy_tables(path):
    table, columns = None, []
    rows = []
    with path.open(encoding="utf-8") as source:
        for line in source:
            if table is None:
                match = re.match(r"COPY public\.(\w+) \((.*?)\) FROM stdin;", line)
                if match:
                    table = match[1]
                    columns = [name.strip().strip('"') for name in match[2].split(",")]
            elif line.rstrip("\r\n") == r"\.":
                yield table, columns, rows
                table, rows = None, []
            else:
                values = [decode_copy(value) for value in line.rstrip("\r\n").split("\t")]
                if len(values) != len(columns):
                    raise CommandError(f"Invalid COPY row in {table}.")
                rows.append(dict(zip(columns, values)))


class Command(BaseCommand):
    help = "Prepare an offline SQLite demo; all data and media stay in this project."

    def add_arguments(self, parser):
        parser.add_argument("--sql", type=Path, help="Local pg_restore --data-only output; empty demo only.")
        parser.add_argument("--profiles", type=Path, help="Local demo after_rows.json overrides.")

    def handle(self, *args, **options):
        if not getattr(settings, "DEMO_MODE", False) or connection.vendor != "sqlite":
            raise CommandError("This command requires core.settings_demo and SQLite.")
        Path(settings.DATABASES["default"]["NAME"]).parent.mkdir(parents=True, exist_ok=True)
        from django.core.management import call_command
        call_command("upgrade_demo_schema", stdout=self.stdout)
        call_command("purge_proctor_evidence", stdout=self.stdout)
        from main_video.models import Category, Course, Section, Users

        sql_path = options["sql"]
        if sql_path and Users.objects.exists():
            raise CommandError("Demo already contains users. Existing data will not be overwritten.")
        if sql_path:
            self.import_backup(sql_path, options["profiles"])

        # Separate, predictable presentation logins; existing users are preserved.
        for login, role, first_name in (
            ("demo-admin", "admin", "Demo Admin"),
            ("demo-teacher", "teacher", "Demo Ustoz"),
            ("demo-student", "student", "Demo Tinglovchi"),
        ):
            user, created = Users.objects.get_or_create(
                hemis_id=login,
                defaults={"username": login, "role": role, "first_name": first_name,
                          "is_staff": role == "admin", "is_superuser": role == "admin"},
            )
            if created:
                user.set_password("Demo12345!")
                user.save(update_fields=["password"])
        teacher = Users.objects.get(hemis_id="demo-teacher")
        if not Course.objects.exists():
            category = Category.objects.create(title="Demo darslar")
            course = Course.objects.create(title="Taqdimot kursi", category=category,
                                           small_description="Video darslar va bilimlarni tekshirish")
            Section.objects.create(title="Kirish", course=course, small_description="Birinchi darslar")
        for course in Course.objects.all():
            course.teacher.add(teacher)

        # Copy actual backed-up media, never unrelated .env files or SQL archives.
        source = settings.BASE_DIR / "backup" / "media"
        for folder in ("category", "courses", "videos", "certificates", "elons", "vazifas", "missiyas"):
            if (source / folder).is_dir():
                for original in (source / folder).rglob("*"):
                    if not original.is_file():
                        continue
                    destination = Path(settings.MEDIA_ROOT) / original.relative_to(source)
                    if not destination.exists():
                        destination.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(original, destination)
        self.stdout.write(self.style.SUCCESS(
            f"Offline demo ready: {Users.objects.count()} users, {Course.objects.count()} courses.\n"
            f"Database: {settings.DATABASES['default']['NAME']}\nMedia: {settings.MEDIA_ROOT}\n"
            "Logins: demo-admin / demo-teacher / demo-student; password: Demo12345!"
        ))

    def import_backup(self, sql_path, profiles_path):
        if not sql_path.is_file():
            raise CommandError(f"Local SQL file not found: {sql_path}")
        overrides = json.loads(profiles_path.read_text(encoding="utf-8")) if profiles_path else {}
        models = {
            model._meta.db_table: model
            for label in ("main_video", "live_quiz")
            for model in apps.get_app_config(label).get_models(include_auto_created=True)
        }
        # Exclude auth permissions and session tokens from the old installation.
        skip = {"main_video_users_groups", "main_video_users_user_permissions"}
        with connection.constraint_checks_disabled(), transaction.atomic():
            for table, columns, rows in read_copy_tables(sql_path):
                if table not in models or table in skip or not rows:
                    continue
                model = models[table]
                fields = list(model._meta.local_concrete_fields)
                rows = overrides.get(table, rows)
                instances = []
                for row in rows:
                    values = {}
                    for field in fields:
                        if field.column not in row:
                            if getattr(field, "auto_now", False) or getattr(field, "auto_now_add", False):
                                values[field.attname] = timezone.now()
                            continue
                        value = row[field.column]
                        if field.get_internal_type() == "BooleanField" and isinstance(value, str):
                            value = value == "t"
                        elif field.get_internal_type() == "JSONField" and isinstance(value, str):
                            value = json.loads(value)
                        elif field.get_internal_type() == "UUIDField" and isinstance(value, str):
                            value = field.to_python(value)
                        values[field.attname] = value
                    # Remote user photos are unavailable in a fully offline demo.
                    if table == "main_video_users":
                        values["image"] = ""
                    instances.append(model(**values))
                columns_sql = ", ".join(connection.ops.quote_name(field.column) for field in fields)
                placeholders = ", ".join(["%s"] * len(fields))
                data = [
                    [field.get_db_prep_save(getattr(obj, field.attname), connection) for field in fields]
                    for obj in instances
                ]
                with connection.cursor() as cursor:
                    cursor.executemany(
                        f"INSERT INTO {connection.ops.quote_name(table)} ({columns_sql}) VALUES ({placeholders})", data
                    )
                self.stdout.write(f"Imported {table}: {len(rows)}")
            connection.check_constraints()
