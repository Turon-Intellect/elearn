"""Isolated tests: never connect to the configured production database.

Run: .venv/Scripts/python.exe -m unittest discover -s tests -p test_demo_seed.py -v
"""
import copy
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from django.conf import settings

TEMP = tempfile.TemporaryDirectory()
if not settings.configured:
    settings.configure(BASE_DIR=Path(TEMP.name), SECRET_KEY="isolated-demo-tests",
                       DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
                       INSTALLED_APPS=[])

import django
django.setup()

from django.core.management.base import CommandError
from django.db import connection
from main_video.management.commands import demo_seed as seed


def fixtures(optional=True):
    users = [dict(id=i, role="student", is_superuser=False, first_name="Old", last_name="Name",
                  hemis_id=f"old-{i}", group_id=None, username=f"login-{i}", password="unchanged")
             for i in range(1, 31)]
    users += [dict(users[0], id=31, role="teacher", hemis_id="teacher-login", username="teacher"),
              dict(users[0], id=32, role="admin", hemis_id="admin-login", username="admin"),
              dict(users[0], id=33, is_superuser=True, hemis_id="super-login", username="super")]
    if optional:
        for u in users:
            u.update(birth_date=None, hemis_teacher_id=None)
    certs = [dict(id=1, user_id=1, course_id=5, pdf="never-touch.pdf"),
             dict(id=2, user_id=31, course_id=5, pdf="teacher.pdf"),
             dict(id=3, user_id=32, course_id=None, pdf="admin.pdf"),
             dict(id=4, user_id=33, course_id=None, pdf="super.pdf")]
    return users, certs, [dict(id=1, name="KI-21-01"), dict(id=2, name="AT-22-03")]


def apply_plan(users, certs, plan):
    for rows, changes in zip((users, certs), plan[:2]):
        lookup = {r["id"]: r for r in rows}
        for pk, fields in changes:
            lookup[pk].update(fields)


class PlannerTests(unittest.TestCase):
    def plan(self, users, certs, groups):
        self.name_plan = seed.build_name_plan(users, getattr(self, 'name_plan', None))
        return seed.build_plan(users, certs, groups, set(users[0]), self.name_plan)

    def test_protection_whitelist_uniqueness_and_idempotence(self):
        users, certs, groups = fixtures()
        # Force a collision with a protected user's existing login.
        users[31]["hemis_id"] = "700000001"
        original = copy.deepcopy(users)
        plan = self.plan(users, certs, groups)
        apply_plan(users, certs, plan)
        self.assertEqual(users[30]["hemis_id"], "teacher-login")
        self.assertEqual(users[31:], original[31:])
        self.assertEqual(users[0]["hemis_id"], "700000002")
        for before, after in zip(original, users):
            self.assertTrue({k for k in before if before[k] != after[k]} <= seed.ALLOWED)
        self.assertEqual(len({u["hemis_id"] for u in users}), len(users))
        self.assertTrue(all("2000-01-01" <= u["birth_date"].isoformat() <= "2006-12-31"
                            for u in users if not seed.protected(u)))
        self.assertEqual(self.plan(users, certs, groups)[:2], ([], []))
        sizes = seed.Counter(u["group_id"] for u in users if u["role"] == "student" and not seed.protected(u))
        self.assertTrue(all(15 <= n <= 30 for n in sizes.values()))

    def test_missing_optional_columns(self):
        users, certs, groups = fixtures(optional=False)
        changes, _, _ = self.plan(users, certs, groups)
        self.assertTrue(all(not ({"birth_date", "hemis_teacher_id"} & set(fields)) for _, fields in changes))

    def test_certificate_course_conflicts_null_courses_and_over_capacity(self):
        users, certs, groups = fixtures()
        certs += [dict(id=i, user_id=1, course_id=None, pdf=f"{i}.pdf") for i in range(5, 10)]
        before = copy.deepcopy(certs)
        plan = self.plan(users, certs, groups)
        apply_plan(users, certs, plan)
        self.assertEqual(certs[0]["user_id"], 1)
        self.assertNotEqual(certs[1]["user_id"], 1)
        self.assertLessEqual(max(seed.Counter(c["user_id"] for c in certs).values()), 3)
        for old, new in zip(before, certs):
            self.assertEqual({k: v for k, v in old.items() if k != "user_id"},
                             {k: v for k, v in new.items() if k != "user_id"})
        owners = {u["id"]: u for u in users}
        self.assertTrue(all(owners[c["user_id"]]["role"] == "student" and not seed.protected(owners[c["user_id"]]) for c in certs))

    def test_impossible_course_capacity_fails_without_mutating_input(self):
        users, _, groups = fixtures()
        certs = [dict(id=i, user_id=31, course_id=5) for i in range(1, 32)]
        snapshot = copy.deepcopy((users, certs, groups))
        with self.assertRaisesRegex(CommandError, "no student"):
            self.plan(users, certs, groups)
        self.assertEqual((users, certs, groups), snapshot)

    def test_no_students_or_insufficient_groups_fail(self):
        users, certs, groups = fixtures()
        with self.assertRaises(CommandError):
            self.plan(users[30:], certs, groups)
        with self.assertRaises(CommandError):
            self.plan(users, certs, [])

    def test_orphaned_certificate_owners_are_reassigned(self):
        users, certs, groups = fixtures()
        certs[0]['user_id'] = None
        certs[1]['user_id'] = 99999
        plan = self.plan(users, certs, groups)
        apply_plan(users, certs, plan)
        self.assertTrue(all(c['user_id'] in range(1, 31) for c in certs))

    def test_full_row_verification_rejects_unapproved_mutation(self):
        users, _, _ = fixtures()
        after = copy.deepcopy(users)
        after[0]["password"] = "bad"
        with self.assertRaises(CommandError):
            seed.verify(users, after, [], seed.ALLOWED)

    def test_every_name_and_surname_changes_even_if_it_matches_old_demo_pool(self):
        users, certs, groups = fixtures()
        for index, user in enumerate(users):
            user['first_name'] = ('Aziz', 'Sardor', 'Behruz', 'Shabnam')[index % 4]
            user['last_name'] = ('Karimov', 'Yusupov', 'Temurov', 'Sanjarova')[index % 4]
        before = copy.deepcopy(users)
        first_hashes = {seed.name_hash(u['first_name']) for u in before}
        last_hashes = {seed.name_hash(u['last_name']) for u in before}
        plan = self.plan(users, certs, groups)
        apply_plan(users, certs, plan)
        for original, changed in zip(before, users):
            if seed.protected(original):
                self.assertEqual(original, changed)
            else:
                self.assertNotEqual(seed.name_hash(original['first_name']), seed.name_hash(changed['first_name']))
                self.assertNotEqual(seed.name_hash(original['last_name']), seed.name_hash(changed['last_name']))
                self.assertNotIn(seed.name_hash(changed['first_name']), first_hashes)
                self.assertNotIn(seed.name_hash(changed['last_name']), last_hashes)
        self.assertEqual(self.plan(users, certs, groups)[:2], ([], []))

    def test_plan_survives_reload_and_ignores_case_and_apostrophe_variants(self):
        users, _, _ = fixtures()
        users[0]['first_name'] = '  ULUG\u02bbBEK  '
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'profiles.json'
            plan = seed.load_name_plan(users, path)
            self.assertTrue(path.exists())
            self.assertEqual(plan, seed.load_name_plan(users, path))
            self.assertNotIn('Old', path.read_text(encoding='utf-8'))
            for names in plan['profiles'].values():
                self.assertNotEqual(seed.name_hash(names['first_name']), seed.name_hash("Ulug‘bek"))
            # A damaged plan cannot quietly reintroduce an original name.
            plan['profiles']['1']['first_name'] = 'old'
            path.write_text(json.dumps(plan), encoding='utf-8')
            with self.assertRaises(CommandError):
                seed.load_name_plan(users, path)

    def test_profiles_mode_preserves_all_logins_and_groups(self):
        users, certs, _ = fixtures()
        names = seed.build_name_plan(users)
        plan = seed.build_plan(users, certs, [], set(users[0]), names, keep_logins_and_groups=True)
        before = copy.deepcopy(users)
        apply_plan(users, certs, plan)
        for old, new in zip(before, users):
            self.assertEqual(old['hemis_id'], new['hemis_id'])
            self.assertEqual(old['group_id'], new['group_id'])
            self.assertTrue({key for key in old if old[key] != new[key]} <=
                            {'first_name', 'last_name', 'birth_date', 'hemis_teacher_id'})
        self.assertEqual(seed.build_plan(users, certs, [], set(users[0]), names, True)[:2], ([], []))

    def test_initial_birthday_and_teacher_id_never_stay_equal(self):
        users, certs, groups = fixtures()
        users[0]['birth_date'] = seed.date(2000, 1, 1) + seed.timedelta(days=137)
        users[30]['hemis_teacher_id'] = 800000031
        before = copy.deepcopy(users)
        plan = self.plan(users, certs, groups)
        apply_plan(users, certs, plan)
        self.assertNotEqual(before[0]['birth_date'], users[0]['birth_date'])
        self.assertNotEqual(before[30]['hemis_teacher_id'], users[30]['hemis_teacher_id'])
        self.assertEqual(self.plan(users, certs, groups)[:2], ([], []))


class CursorAdapter:
    """Translate PostgreSQL control statements for isolated SQLite flow tests."""
    def __init__(self, cursor):
        self.cursor = cursor
        self.fake_rows = None

    def __enter__(self):
        self.cursor.__enter__()
        return self

    def __exit__(self, *args):
        return self.cursor.__exit__(*args)

    def __getattr__(self, key):
        return getattr(self.cursor, key)

    def execute(self, sql, params=None):
        self.fake_rows = None
        if sql.startswith(("SET ", "LOCK ")):
            return
        if "information_schema.columns" in sql:
            self.cursor.execute(f'PRAGMA table_info("{params[0]}")')
            self.fake_rows = [(r[1], r[2], "NO" if r[3] else "YES") for r in self.cursor.fetchall()]
            return
        return self.cursor.execute(sql.replace(" FOR UPDATE", ""), params)

    def fetchall(self):
        return self.fake_rows if self.fake_rows is not None else self.cursor.fetchall()


class ConnectionAdapter:
    vendor = "postgresql"
    introspection = connection.introspection

    def cursor(self):
        return CursorAdapter(connection.cursor())


class TransactionTests(unittest.TestCase):
    def setUp(self):
        self.name_path = Path(settings.BASE_DIR) / 'storage' / 'logs' / 'demo-seed-profiles.json'
        self.name_path.unlink(missing_ok=True)
        self.users, self.certs, self.groups = fixtures()
        with connection.cursor() as cursor:
            cursor.execute('CREATE TABLE main_video_users (id INTEGER PRIMARY KEY, role TEXT, is_superuser BOOLEAN, first_name TEXT, last_name TEXT, hemis_id TEXT UNIQUE, group_id INTEGER, username TEXT, password TEXT, birth_date DATE, hemis_teacher_id BIGINT UNIQUE)')
            cursor.execute('CREATE TABLE main_video_certificate (id INTEGER PRIMARY KEY, user_id INTEGER, course_id INTEGER, pdf TEXT, UNIQUE(user_id,course_id))')
            cursor.execute('CREATE TABLE main_video_group (id INTEGER PRIMARY KEY, name TEXT)')
            for table, rows in ((seed.USERS, self.users), (seed.CERTIFICATES, self.certs), (seed.GROUPS, self.groups)):
                for row in rows:
                    fields = ','.join(row)
                    values = ','.join(['%s'] * len(row))
                    cursor.execute(f'INSERT INTO {table} ({fields}) VALUES ({values})', list(row.values()))
        self.command = seed.Command(stdout=io.StringIO())

    def tearDown(self):
        with connection.cursor() as cursor:
            for table in (seed.CERTIFICATES, seed.USERS, seed.GROUPS):
                cursor.execute(f'DROP TABLE {table}')

    def snapshot(self):
        with connection.cursor() as cursor:
            return [seed.read_rows(cursor, t) for t in (seed.USERS, seed.CERTIFICATES, seed.GROUPS)]

    def run_command(self, dry=False):
        with patch.object(seed, 'connection', ConnectionAdapter()):
            self.command.handle(dry_run=dry, force=not dry)

    def test_dry_run_no_writes_and_force_twice_idempotent(self):
        before = self.snapshot()
        self.run_command(dry=True)
        self.assertEqual(self.snapshot(), before)
        self.run_command()
        after = self.snapshot()
        self.assertNotEqual(after, before)
        self.run_command()
        self.assertEqual(self.snapshot(), after)

    def test_failure_after_updates_rolls_back_all_rows(self):
        before = self.snapshot()
        with patch.object(seed, 'verify', side_effect=CommandError('injected verification failure')):
            with self.assertRaisesRegex(CommandError, 'injected'):
                self.run_command()
        self.assertEqual(self.snapshot(), before)

    def test_unique_constraint_failure_rolls_back_profiles_too(self):
        before = self.snapshot()
        original_apply = self.command.apply_changes

        def violate_unique(cursor, table, changes, allowed):
            if table == seed.CERTIFICATES:
                cursor.execute('UPDATE main_video_certificate SET user_id=1 WHERE id=2')
            else:
                original_apply(cursor, table, changes, allowed)

        from django.db import IntegrityError
        with patch.object(self.command, 'apply_changes', side_effect=violate_unique):
            with self.assertRaises(IntegrityError):
                self.run_command()
        self.assertEqual(self.snapshot(), before)


if __name__ == '__main__':
    unittest.main()
