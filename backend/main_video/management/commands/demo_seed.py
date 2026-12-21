"""Prepare demo profiles without model saves, migrations, or file operations.

SQL introspection deliberately supports legacy databases missing optional columns.
Only --force writes; the operator must take and test a pg_dump first.
"""

import hashlib
import json
import logging
import math
import os
import re
import tempfile
import unicodedata
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction


USERS = "main_video_users"
CERTIFICATES = "main_video_certificate"
GROUPS = "main_video_group"
ALLOWED = {"hemis_id", "hemis_teacher_id", "first_name", "last_name", "birth_date", "group_id"}
MALE_ROOTS = ("Behruz", "Temur", "Kamol", "Sanjar", "Sherzod", "Miraziz", "Shavkat", "Nurbek",
              "Farrux", "Akmal", "Oybek", "Islom", "Davron", "Jasur", "Umid", "Zafar",
              "Shuhrat", "Ilhom", "Alisher", "Bobur", "Rustam", "Anvar", "Abror", "Jalol",
              "Komil", "Mansur", "Murod", "Nodir", "Otabek", "Sarvar", "Ulug‘bek", "Shukur")
FEMALE_ROOTS = ("Gulrux", "Shabnam", "Maftuna", "Rayhona", "Durdona", "Muslima", "Marjona", "Munisa",
                "Feruza", "Shirin", "Gulnoza", "Nigora", "Nafisa", "Sabina", "Ozoda", "Ruxshona",
                "Zuhra", "Zebo", "Go‘zal", "Lobar", "Shahlo", "Iroda", "Nodira", "Sayyora")
FAMILY_ROOTS = ("Temur", "Sanjar", "Shavkat", "Kamol", "Davron", "Jasur", "Umid", "Zafar",
                "Ilhom", "Rustam", "Anvar", "Abror", "Jalol", "Komil", "Mansur", "Murod",
                "Nodir", "Sarvar", "Shukur", "Nurislom", "Shamsiddin", "Nuriddin", "Faxriddin",
                "Qutlug‘murod", "Xayrulla", "Mirjalol", "Mirkomil", "Mirsaid", "Abdulaziz", "Abdulhakim")


def name_hash(value):
    # Case, whitespace, and apostrophe variants must not disguise an original name.
    value = unicodedata.normalize("NFKC", value or "").casefold()
    for mark in ("‘", "’", "ʻ", "ʼ", "`", "´"):
        value = value.replace(mark, "'")
    return hashlib.sha256(" ".join(value.split()).encode("utf-8")).hexdigest()


def build_name_plan(users, previous=None):
    """Persist invented targets so original-name exclusion and repeatability coexist.

    Only hashes of original names are kept. Never infer that a real user was
    already seeded merely because their name happens to match a generated name.
    """
    if previous is not None and (previous.get("version") != 1 or not isinstance(previous.get("profiles"), dict)):
        raise CommandError("Invalid demo name plan; preserve the file and inspect it before continuing.")
    plan = json.loads(json.dumps(previous)) if previous is not None else {
        "version": 1, "original_first_hashes": [], "original_last_hashes": [], "profiles": {}}
    profiles = plan["profiles"]
    new_users = [u for u in users if str(u["id"]) not in profiles and not protected(u)
                 and u["role"] in ("student", "teacher")]
    baseline = users if previous is None else new_users
    first_hashes = set(plan["original_first_hashes"]) | {name_hash(u["first_name"]) for u in baseline}
    last_hashes = set(plan["original_last_hashes"]) | {name_hash(u["last_name"]) for u in baseline}
    male = [root + suffix for suffix in ("", "jon", "bek") for root in MALE_ROOTS
            if name_hash(root + suffix) not in first_hashes]
    female = [root + suffix for suffix in ("", "xon", "bonu") for root in FEMALE_ROOTS
              if name_hash(root + suffix) not in first_hashes]
    families = [root + suffix for suffix in ("ov", "ev", "jonov", "bekov") for root in FAMILY_ROOTS
                if name_hash(root + suffix) not in last_hashes and name_hash(root + suffix + "a") not in last_hashes]
    if new_users and (not male or not female or not families):
        raise CommandError("Not enough new names outside the original-name set; no database changes made.")
    for user in new_users:
        index = user["id"] - 1
        feminine = index % 2 == 1
        names = female if feminine else male
        position = index // 2
        first = names[position % len(names)]
        last = families[(position // len(names)) % len(families)] + ("a" if feminine else "")
        profiles[str(user["id"])] = {"first_name": first, "last_name": last}
    users_by_id = {str(user['id']): user for user in users}
    for key, names in profiles.items():
        if "birth_date" not in names:
            birthday = date(2000, 1, 1) + timedelta(days=(int(key) * 137) % 2557)
            if str(users_by_id.get(key, {}).get("birth_date")) == birthday.isoformat():
                birthday = date(2000, 1, 1) + timedelta(days=((int(key) * 137) + 1) % 2557)
            names["birth_date"] = birthday.isoformat()
        if (set(names) != {"first_name", "last_name", "birth_date"} or
                any(not isinstance(value, str) or not value.strip() or len(value) > 150 for value in names.values()) or
                name_hash(names["first_name"]) in first_hashes or name_hash(names["last_name"]) in last_hashes):
            raise CommandError("Demo name plan contains an original/invalid name; no database changes made.")
        if not date(2000, 1, 1) <= date.fromisoformat(names["birth_date"]) <= date(2006, 12, 31):
            raise CommandError("Invalid demo birth date.")
    plan["original_first_hashes"] = sorted(first_hashes)
    plan["original_last_hashes"] = sorted(last_hashes)
    return plan


def load_name_plan(users, path):
    try:
        previous = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
        plan = build_name_plan(users, previous)
    except (ValueError, KeyError, TypeError) as exc:
        raise CommandError("Cannot read demo name plan; inspect it before continuing.") from exc
    if plan != previous:
        # Save before SQL writes: a rollback keeps the same plan for the next run.
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as output:
            temp_path = Path(output.name)
            json.dump(plan, output, ensure_ascii=False, indent=2)
            output.write("\n")
        try:
            os.replace(temp_path, path)
        finally:
            temp_path.unlink(missing_ok=True)
    return plan


def protected(user):
    # Equivalent to Q(role='admin') | Q(is_superuser=True); also protect legacy superadmin.
    return user["role"] in ("admin", "superadmin") or bool(user["is_superuser"])


def allocate_id(user, field, occupied, start, first, last):
    current = user.get(field)
    # Recognize a previous run's numeric demo ID, including collision fallbacks.
    if (user["first_name"], user["last_name"]) == (first, last) and current is not None:
        value = str(current)
        if value.isdigit() and start <= int(value) < start + 100_000_000:
            return current
    candidate = start + user["id"] % 100_000_000
    for _ in range(100_000_000):
        if str(candidate) not in occupied:
            occupied.add(str(candidate))
            return str(candidate) if field == "hemis_id" else candidate
        candidate = start + (candidate - start + 1) % 100_000_000
    raise CommandError(f"No free demo ID for {field}.")


def build_plan(users, certificates, groups, columns, name_plan, keep_logins_and_groups=False):
    """Pure planning: dry-run and force share exactly the same decisions."""
    eligible = [u for u in users if not protected(u) and u["role"] in ("student", "teacher")]
    students = [u for u in eligible if u["role"] == "student"]
    if not students:
        raise CommandError("No eligible students; no changes made.")
    minimum_groups = math.ceil(len(students) / 30)
    count = min(math.ceil(len(students) / 25), len(groups))
    if not keep_logins_and_groups and (count < minimum_groups or len(students) // max(count, 1) < 15):
        raise CommandError("Existing groups cannot provide 15–30 students per used group. No groups will be created.")
    # Prefer existing conventional group names; never rename or insert groups.
    groups = sorted(groups, key=lambda g: (not bool(re.fullmatch(r"[A-Z]{2,4}-\d{2}-\d{2}", g["name"])), g["id"]))[:count]
    group_for = {} if keep_logins_and_groups else {u["id"]: groups[i % count]["id"] for i, u in enumerate(students)}
    occupied = {field: {str(u[field]) for u in users if u.get(field) is not None}
                for field in ("hemis_id", "hemis_teacher_id") if field in columns}
    user_changes = []
    for user in eligible:
        names = name_plan["profiles"][str(user["id"])]
        first, last = names["first_name"], names["last_name"]
        birthday = date.fromisoformat(names["birth_date"])
        target = {"first_name": first, "last_name": last}
        if "birth_date" in columns:
            target["birth_date"] = birthday
        if user["role"] == "student":
            if not keep_logins_and_groups:
                target["hemis_id"] = allocate_id(user, "hemis_id", occupied["hemis_id"], 700_000_000, first, last)
                target["group_id"] = group_for[user["id"]]
        elif "hemis_teacher_id" in columns:
            target["hemis_teacher_id"] = allocate_id(user, "hemis_teacher_id", occupied["hemis_teacher_id"], 800_000_000, first, last)
        changes = {key: value for key, value in target.items() if user[key] != value}
        if changes:
            user_changes.append((user["id"], changes))

    student_ids = {u["id"] for u in students}
    counts = Counter()
    courses = defaultdict(set)
    pending = []
    for cert in certificates:
        owner, course = cert["user_id"], cert["course_id"]
        if owner in student_ids and counts[owner] < 3 and (course is None or course not in courses[owner]):
            counts[owner] += 1
            if course is not None:
                courses[owner].add(course)
        else:
            pending.append(cert)
    # Old pairs are also reserved so sequential UPDATEs cannot hit a pair that
    # another certificate is scheduled to vacate later in this transaction.
    old_pairs = {(c["user_id"], c["course_id"]) for c in certificates if c["course_id"] is not None}
    certificate_changes = []
    for cert in pending:
        course = cert["course_id"]
        candidates = [sid for sid in student_ids if counts[sid] < 3 and
                      (course is None or (course not in courses[sid] and (sid, course) not in old_pairs))]
        if not candidates:
            raise CommandError(f"Certificate {cert['id']}, course={course}: no student with a free course slot and <3 certificates. Entire run cancelled.")
        owner = min(candidates, key=lambda sid: (counts[sid], sid))
        counts[owner] += 1
        if course is not None:
            courses[owner].add(course)
        certificate_changes.append((cert["id"], {"user_id": owner}))
    return user_changes, certificate_changes, dict(sorted(Counter(counts[sid] for sid in student_ids).items()))


def read_rows(cursor, table):
    cursor.execute(f'SELECT * FROM "{table}" ORDER BY id')
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row)) for row in cursor.fetchall()]


def verify(before, after, changes, allowed):
    expected = {row["id"]: dict(row) for row in before}
    for pk, fields in changes:
        if not set(fields) <= allowed:
            raise CommandError("Unexpected column in update plan.")
        expected[pk].update(fields)
    if expected != {row["id"]: row for row in after}:
        raise CommandError("Full-row verification failed; rolling back.")


class Command(BaseCommand):
    help = "Safely plan/apply demo profiles and student-only certificate ownership. Take pg_dump first."
    requires_system_checks = []

    def add_arguments(self, parser):
        mode = parser.add_mutually_exclusive_group(required=True)
        mode.add_argument("--dry-run", action="store_true", help="Read-only report; no database writes")
        mode.add_argument("--force", action="store_true", help="Apply after operator has taken and tested backup")
        parser.add_argument("--keep-logins-and-groups", action="store_true",
                            help="Update only names, birth dates and teacher IDs; preserve all logins/groups")

    def handle(self, *args, **options):
        log_path = Path(settings.BASE_DIR) / "storage" / "logs" / "demo-seed.log"
        log_path.parent.mkdir(parents=True, exist_ok=True)
        logger = logging.getLogger("demo_seed")
        logger.setLevel(logging.INFO)
        logger.propagate = False
        handler = logging.FileHandler(log_path, encoding="utf-8")
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        logger.addHandler(handler)
        try:
            self.run_seed(options, logger)
        except Exception:
            logger.exception("FAILED: transaction rolled back / no changes committed")
            raise
        finally:
            logger.removeHandler(handler)
            handler.close()

    def run_seed(self, options, logger):
        if connection.vendor != "postgresql":
            raise CommandError("This command requires PostgreSQL.")
        dry = options["dry_run"]
        keep_logins = options.get("keep_logins_and_groups", False)
        allowed = ALLOWED - {"hemis_id", "group_id"} if keep_logins else ALLOWED
        with transaction.atomic():
            with connection.cursor() as cursor:
                if dry:
                    cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
                else:
                    cursor.execute("SET LOCAL lock_timeout = '10s'")
                    # Serialize writers, including inserts and role changes. Row locks
                    # alone would not prevent concurrent unique-ID collisions.
                    cursor.execute('LOCK TABLE "main_video_users", "main_video_certificate", "main_video_group" IN SHARE ROW EXCLUSIVE MODE')
                    cursor.execute("SELECT id FROM main_video_users WHERE role='student' AND NOT is_superuser FOR UPDATE")
                    cursor.fetchall()
                for table in (USERS, CERTIFICATES):
                    cursor.execute("SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=%s ORDER BY ordinal_position", [table])
                    self.stdout.write(f"SCHEMA {table}: " + json.dumps(cursor.fetchall()))
                cursor.execute("SELECT course_id, COUNT(*) FROM main_video_certificate GROUP BY course_id HAVING COUNT(*)>1 ORDER BY course_id")
                self.stdout.write("COURSE_DISTRIBUTION: " + json.dumps(cursor.fetchall()))
                users = read_rows(cursor, USERS)
                certificates = read_rows(cursor, CERTIFICATES)
                groups = read_rows(cursor, GROUPS)
                columns = {c.name for c in connection.introspection.get_table_description(cursor, USERS)}
                required = {"id", "role", "is_superuser", "first_name", "last_name", "hemis_id", "group_id"}
                if not required <= columns:
                    raise CommandError(f"Missing required columns: {sorted(required - columns)}")
                for optional in ("birth_date", "hemis_teacher_id"):
                    if optional not in columns:
                        self.stdout.write(f"SKIP missing optional column: {optional}")
                name_path = Path(settings.BASE_DIR) / "storage" / "logs" / "demo-seed-profiles.json"
                name_plan = load_name_plan(users, name_path)
                user_changes, cert_changes, distribution = build_plan(users, certificates, groups, columns, name_plan, keep_logins)
                summary = {"mode": "dry-run" if dry else "force", "users_to_update": len(user_changes),
                           "certificates_to_reassign": len(cert_changes), "certificate_total": len(certificates),
                           "students_by_certificate_count": distribution,
                           "first_names_to_replace": sum("first_name" in fields for _, fields in user_changes),
                           "last_names_to_replace": sum("last_name" in fields for _, fields in user_changes),
                           "birth_dates_to_replace": sum("birth_date" in fields for _, fields in user_changes),
                           "teacher_ids_to_replace": sum("hemis_teacher_id" in fields for _, fields in user_changes),
                           "keep_logins_and_groups": keep_logins,
                           "name_plan": str(name_path)}
                for pk, changes in user_changes:
                    logger.info("%s user=%s fields=%s", summary["mode"], pk, json.dumps(changes, default=str))
                for pk, fields in cert_changes:
                    logger.info("%s certificate=%s new_user_id=%s", summary["mode"], pk, fields["user_id"])
                self.stdout.write(json.dumps(summary, ensure_ascii=False))
                logger.info("PLAN %s", json.dumps(summary))
                if not dry:
                    self.apply_changes(cursor, USERS, user_changes, allowed)
                    self.apply_changes(cursor, CERTIFICATES, cert_changes, {"user_id"})
                    after_users = read_rows(cursor, USERS)
                    after_certs = read_rows(cursor, CERTIFICATES)
                    verify(users, after_users, user_changes, allowed)
                    verify(certificates, after_certs, cert_changes, {"user_id"})
                    verify(groups, read_rows(cursor, GROUPS), [], set())
                    lookup = {u["id"]: u for u in after_users}
                    pairs, totals = set(), Counter()
                    for cert in after_certs:
                        owner = lookup.get(cert["user_id"])
                        if owner is None or owner["role"] != "student" or protected(owner):
                            raise CommandError("Invalid certificate owner; rolling back.")
                        pair = (owner["id"], cert["course_id"])
                        if cert["course_id"] is not None and pair in pairs:
                            raise CommandError("Duplicate user/course; rolling back.")
                        pairs.add(pair)
                        totals[owner["id"]] += 1
                    if any(total > 3 for total in totals.values()):
                        raise CommandError("Certificate capacity exceeded; rolling back.")
                    for field in ("hemis_id", "hemis_teacher_id"):
                        if field in columns:
                            values = [u[field] for u in after_users if u[field] is not None]
                            if len(values) != len(set(values)):
                                raise CommandError(f"Duplicate {field}; rolling back.")
                    # Constraint failures must happen before the success log.
                    cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")
        logger.info("%s", "DRY-RUN COMPLETE: no DB writes" if dry else "COMMITTED: full-row checks passed")
        self.stdout.write(self.style.SUCCESS("DRY-RUN: no database writes." if dry else "COMMITTED: full-row checks passed."))

    @staticmethod
    def apply_changes(cursor, table, changes, allowed):
        for pk, fields in changes:
            if not set(fields) <= allowed:
                raise CommandError("Column whitelist violation.")
            assignments = ", ".join(f'"{field}"=%s' for field in fields)
            guard = ""
            if table == USERS:
                guard = " AND role IN ('student','teacher') AND role NOT IN ('admin','superadmin') AND NOT is_superuser"
            cursor.execute(f'UPDATE "{table}" SET {assignments} WHERE id=%s{guard}', [*fields.values(), pk])
            if cursor.rowcount != 1:
                raise CommandError(f"Protected/missing row in {table}; rolling back.")
