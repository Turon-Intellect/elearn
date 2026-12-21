import json
import os
import time
from urllib.parse import urlsplit
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, Iterable, Optional

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError


# ====== HEMIS CONFIG ======
BASE_URL = os.environ.get("HEMIS_API_BASE_URL", "").strip().rstrip("/")
LOGIN = os.environ.get("HEMIS_API_LOGIN", "").strip()
PASSWORD = os.environ.get("HEMIS_API_PASSWORD", "")

STUDENTS_ENDPOINT = "/hemis/students"
TEACHERS_ENDPOINT = "/hemis/teacher"

CONNECT_TIMEOUT = 10
READ_TIMEOUT = 60
MAX_RETRIES = 3
RETRY_WAIT_SECONDS = 2.0

PAGE_SIZE_STUDENTS = 200
PAGE_SIZE_TEACHERS = 20

GREEN = "\033[92m"
RED = "\033[91m"
RESET = "\033[0m"


def _json_loads_maybe(value: Any) -> Optional[Dict[str, Any]]:
    """HEMIS image fields can be JSON-string, dict, '', or '\"\"'."""
    if value is None:
        return None
    if isinstance(value, dict):
        return value
    if not isinstance(value, str):
        return None

    s = value.strip()
    if not s or s == '""':
        return None

    try:
        obj = json.loads(s)
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def _build_img_url(img_obj: Optional[Dict[str, Any]]) -> Optional[str]:
    """base_url + '/' + path -> full URL"""
    if not img_obj:
        return None

    base_url = (img_obj.get("base_url") or "").strip()
    path = (img_obj.get("path") or "").strip()
    if not base_url or not path:
        return None

    return f"{base_url.rstrip('/')}/{path.lstrip('/')}"


def _safe_decimal(v: Any) -> Decimal:
    if v is None or v == "":
        return Decimal("0")
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError):
        return Decimal("0")


def _safe_int(value: Any) -> Optional[int]:
    if value in (None, "", '""'):
        return None
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return None


def _parse_birth_date(value: Any):
    if value in (None, "", '""'):
        return None

    if hasattr(value, "year") and hasattr(value, "month") and hasattr(value, "day"):
        return value

    text = str(value).strip()
    if not text:
        return None

    if "T" in text:
        text = text.split("T", 1)[0].strip()
    if " " in text and "-" in text:
        text = text.split(" ", 1)[0].strip()

    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d-%m-%Y", "%Y/%m/%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _extract_birth_date(row: Dict[str, Any]):
    keys = (
        "birth_date",
        "birthdate",
        "birthday",
        "birthDay",
        "date_of_birth",
        "birthDate",
        "student_birth_date",
        "employee_birth_date",
    )
    for key in keys:
        birth_date = _parse_birth_date(row.get(key))
        if birth_date:
            return birth_date
    return None


def _fio(first: str, second: str, third: str) -> str:
    parts = [(second or "").strip(), (first or "").strip(), (third or "").strip()]
    fio = " ".join([p for p in parts if p])
    return fio.strip() or "NO_NAME"


class Command(BaseCommand):
    help = "Import HEMIS students/teachers into local Users."

    def add_arguments(self, parser):
        parser.add_argument("--only", choices=["students", "teachers", "both"], default="both")
        parser.add_argument("--reset-passwords", action="store_true", help="existing userlarda ham passwordni set qiladi")
        parser.add_argument("--dry-run", action="store_true", help="DBga yozmaydi, faqat log")
        parser.add_argument("--timeout-connect", type=int, default=CONNECT_TIMEOUT)
        parser.add_argument("--timeout-read", type=int, default=READ_TIMEOUT)
        parser.add_argument("--retries", type=int, default=MAX_RETRIES)
        parser.add_argument("--retry-wait", type=float, default=RETRY_WAIT_SECONDS)
        parser.add_argument("--students-page-size", type=int, default=PAGE_SIZE_STUDENTS)
        parser.add_argument("--teachers-page-size", type=int, default=PAGE_SIZE_TEACHERS)

    # ---------- HTTP ----------
    def _request_with_retry(
        self,
        *,
        session: requests.Session,
        method: str,
        url: str,
        timeout: tuple[int, int],
        retries: int,
        retry_wait: float,
        **kwargs,
    ) -> requests.Response:
        last_exc: Optional[Exception] = None

        for attempt in range(1, retries + 1):
            try:
                response = session.request(method=method, url=url, timeout=timeout, **kwargs)
            except (requests.Timeout, requests.ConnectionError) as exc:
                last_exc = exc
                if attempt < retries:
                    self.stdout.write(
                        self.style.WARNING(
                            f"[RETRY {attempt}/{retries}] {method} {url} timeout/connection error: {type(exc).__name__}"
                        )
                    )
                    time.sleep(retry_wait)
                    continue
                break

            if response.status_code >= 500 and attempt < retries:
                self.stdout.write(
                    self.style.WARNING(
                        f"[RETRY {attempt}/{retries}] {method} {url} server error HTTP {response.status_code}"
                    )
                )
                time.sleep(retry_wait)
                continue

            return response

        if last_exc is not None:
            raise RuntimeError(f"{method} {url} failed after {retries} attempts") from None
        raise RuntimeError(f"{method} {url} failed after {retries} attempts")

    def _api_login(
        self,
        session: requests.Session,
        *,
        timeout: tuple[int, int],
        retries: int,
        retry_wait: float,
    ) -> str:
        url = f"{BASE_URL}/auth/login"
        r = self._request_with_retry(
            session=session,
            method="POST",
            url=url,
            params={"login": LOGIN, "password": PASSWORD},
            allow_redirects=False,
            headers={"accept": "*/*"},
            timeout=timeout,
            retries=retries,
            retry_wait=retry_wait,
        )
        r.raise_for_status()

        try:
            payload = r.json()
        except ValueError as exc:
            raise RuntimeError("HEMIS login JSON format noto'g'ri") from exc

        token = payload.get("token")
        if not token:
            raise RuntimeError("HEMIS login: token qaytmadi")

        return token

    def _fetch_pages(
        self,
        session: requests.Session,
        url: str,
        headers: Dict[str, str],
        page_size: int,
        *,
        timeout: tuple[int, int],
        retries: int,
        retry_wait: float,
    ) -> Iterable[Dict[str, Any]]:
        curr = 1
        total = None

        while True:
            r = self._request_with_retry(
                session=session,
                method="GET",
                url=url,
                headers=headers,
                params={"currPage": curr, "size": page_size, "descending": "false", "order_by_": "id"},
                timeout=timeout,
                retries=retries,
                retry_wait=retry_wait,
            )
            r.raise_for_status()
            payload = r.json()

            if total is None:
                total = int(payload.get("total") or 0)

            rows = payload.get("rows") or []
            if not rows:
                break

            for row in rows:
                if isinstance(row, dict):
                    yield row

            if total and curr * page_size >= total:
                break
            if not total and len(rows) < page_size:
                break

            curr += 1

    # ---------- CORE UPSERT ----------
    def _upsert(
        self,
        *,
        User,
        hemis_id: str,
        role: str,
        group_name: Optional[str],
        first_name: Optional[str],
        last_name: Optional[str],
        third_name: Optional[str],
        birth_date,
        kurs: Optional[str],
        avg_mark: Optional[Decimal],
        img_url: Optional[str],
        hemis_teacher_id: Optional[int],
        reset_passwords: bool,
        dry_run: bool,
    ):
        user = None
        if role == "teacher" and hemis_teacher_id is not None:
            user = User.objects.filter(hemis_teacher_id=hemis_teacher_id).first()
        if user is None:
            user = User.objects.filter(hemis_id=hemis_id).first()

        created = user is None
        if created:
            user = User(hemis_id=hemis_id)

        # username unique bo'lishi shart
        user.hemis_id = hemis_id
        user.username = hemis_id

        user.role = role
        group_obj = None
        if group_name:
            group_model = User._meta.get_field("group").remote_field.model
            group_obj, _ = group_model.objects.get_or_create(name=group_name[:100])
        user.group = group_obj

        user.first_name = first_name or ""
        user.last_name = last_name or ""
        user.third_name = third_name or None
        if role == "teacher":
            user.hemis_teacher_id = hemis_teacher_id
        if birth_date is not None:
            user.birth_date = birth_date

        if role == "student":
            user.kurs = kurs or None
            user.avg_mark = avg_mark if avg_mark is not None else Decimal("0")

        if img_url:
            user.image = img_url

        if created or reset_passwords:
            user.set_password(hemis_id)

        if not dry_run:
            user.save()

        return created

    def handle(self, *args, **options):
        if not getattr(settings, "OUTBOUND_INTEGRATIONS_ENABLED", False):
            raise CommandError("Tashqi integratsiyalar ushbu muhitda o'chirilgan.")
        if not all((BASE_URL, LOGIN, PASSWORD)):
            raise CommandError("HEMIS_API_BASE_URL, HEMIS_API_LOGIN va HEMIS_API_PASSWORD talab qilinadi.")
        endpoint = urlsplit(BASE_URL)
        if endpoint.scheme != "https" or not endpoint.hostname or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment:
            raise CommandError("HEMIS_API_BASE_URL hisob ma'lumotlarisiz HTTPS manzil bo'lishi kerak.")

        only = options["only"]
        reset_passwords = options["reset_passwords"]
        dry_run = options["dry_run"]

        timeout_connect = max(1, int(options["timeout_connect"]))
        timeout_read = max(1, int(options["timeout_read"]))
        retries = max(1, int(options["retries"]))
        retry_wait = max(0.0, float(options["retry_wait"]))
        students_page_size = max(1, int(options["students_page_size"]))
        teachers_page_size = max(1, int(options["teachers_page_size"]))
        timeout = (timeout_connect, timeout_read)

        User = get_user_model()
        session = requests.Session()
        # Proxy envlar ba'zi lokal tarmoqlarda so'rovni osib qo'yadi
        session.trust_env = False

        self.stdout.write(
            f"HEMIS ulanish boshlandi: base={BASE_URL}, timeout={timeout_connect}/{timeout_read}s, retries={retries}"
        )

        try:
            token = self._api_login(
                session,
                timeout=timeout,
                retries=retries,
                retry_wait=retry_wait,
            )
        except Exception as exc:
            raise CommandError(
                "HEMIS login ishlamadi. Ulanish va hisob sozlamalarini tekshiring."
            ) from None

        headers = {"accept": "*/*", "Authorization": f"Bearer {token}"}

        created_count = 0
        updated_count = 0
        error_count = 0
        skipped_count = 0

        # ---------- STUDENTS ----------
        if only in ("students", "both"):
            url = f"{BASE_URL}{STUDENTS_ENDPOINT}"
            try:
                for row in self._fetch_pages(
                    session,
                    url,
                    headers,
                    students_page_size,
                    timeout=timeout,
                    retries=retries,
                    retry_wait=retry_wait,
                ):
                    hemis_id = (row.get("student_id_number") or "").strip()
                    fio = _fio(row.get("first_name"), row.get("second_name"), row.get("third_name"))

                    if not hemis_id:
                        skipped_count += 1
                        print(f"{RED}X{RESET} [student] SKIP(no hemis_id) {fio}")
                        continue

                    try:
                        img_obj = _json_loads_maybe(row.get("image"))
                        img_url = _build_img_url(img_obj)
                        birth_date = _extract_birth_date(row)

                        created = self._upsert(
                            User=User,
                            hemis_id=hemis_id,
                            role="student",
                            group_name=(row.get("group_name") or "").strip(),
                            first_name=(row.get("first_name") or "").strip(),
                            last_name=(row.get("second_name") or "").strip(),
                            third_name=(row.get("third_name") or "").strip(),
                            birth_date=birth_date,
                            kurs=(row.get("course") or "").strip(),
                            avg_mark=_safe_decimal(row.get("avg_mark")),
                            img_url=img_url,
                            hemis_teacher_id=None,
                            reset_passwords=reset_passwords,
                            dry_run=dry_run,
                        )

                        if created:
                            created_count += 1
                            print(f"{GREEN}OK{RESET} [student][CREATED] {fio} | hemis_id={hemis_id}")
                        else:
                            updated_count += 1
                            print(f"{GREEN}OK{RESET} [student][UPDATED] {fio} | hemis_id={hemis_id}")

                    except Exception as exc:
                        error_count += 1
                        print(f"{RED}X{RESET} [student][ERROR] {fio} | hemis_id={hemis_id} | {exc}")
            except Exception as exc:
                error_count += 1
                self.stdout.write(self.style.ERROR(f"[students][FATAL] endpoint error: {exc}"))

        # ---------- TEACHERS ----------
        if only in ("teachers", "both"):
            url = f"{BASE_URL}{TEACHERS_ENDPOINT}"
            try:
                for row in self._fetch_pages(
                    session,
                    url,
                    headers,
                    teachers_page_size,
                    timeout=timeout,
                    retries=retries,
                    retry_wait=retry_wait,
                ):
                    raw = row.get("employee_id_number")
                    hemis_id = raw.strip() if isinstance(raw, str) else ""
                    hemis_teacher_id = _safe_int(row.get("id"))
                    fio = _fio(row.get("first_name"), row.get("second_name"), row.get("third_name"))

                    if not hemis_id:
                        skipped_count += 1
                        print(f"{RED}X{RESET} [teacher] SKIP(no hemis_id) {fio}")
                        continue

                    try:
                        img_obj = _json_loads_maybe(row.get("employee_img"))
                        img_url = _build_img_url(img_obj)
                        birth_date = _extract_birth_date(row)

                        created = self._upsert(
                            User=User,
                            hemis_id=hemis_id,
                            role="teacher",
                            group_name=(row.get("department_name") or "").strip(),
                            first_name=(row.get("first_name") or "").strip(),
                            last_name=(row.get("second_name") or "").strip(),
                            third_name=(row.get("third_name") or "").strip(),
                            birth_date=birth_date,
                            kurs=None,
                            avg_mark=None,
                            img_url=img_url,
                            hemis_teacher_id=hemis_teacher_id,
                            reset_passwords=reset_passwords,
                            dry_run=dry_run,
                        )

                        if created:
                            created_count += 1
                            print(
                                f"{GREEN}OK{RESET} [teacher][CREATED] {fio} | hemis_id={hemis_id} | hemis_teacher_id={hemis_teacher_id}"
                            )
                        else:
                            updated_count += 1
                            print(
                                f"{GREEN}OK{RESET} [teacher][UPDATED] {fio} | hemis_id={hemis_id} | hemis_teacher_id={hemis_teacher_id}"
                            )

                    except Exception as exc:
                        error_count += 1
                        print(
                            f"{RED}X{RESET} [teacher][ERROR] {fio} | hemis_id={hemis_id} | hemis_teacher_id={hemis_teacher_id} | {exc}"
                        )
            except Exception as exc:
                error_count += 1
                self.stdout.write(self.style.ERROR(f"[teachers][FATAL] endpoint error: {exc}"))

        print("\n==== SUMMARY ====")
        print(f"Created: {created_count}")
        print(f"Updated: {updated_count}")
        print(f"Skipped: {skipped_count}")
        print(f"Errors:  {error_count}")
        if dry_run:
            print("DRY-RUN: DBga yozilmadi.")
