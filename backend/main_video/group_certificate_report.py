from collections import defaultdict
from datetime import timedelta
from io import BytesIO

from django.utils import timezone
from django.utils.text import slugify
from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt

from .certificate_services import ensure_certificate_assets
from .models import Certificate, QuizResult, Users


DEFAULT_REPORT_WINDOW_DAYS = 45


def _student_full_name(user):
    full_name = f"{(user.first_name or '').strip()} {(user.last_name or '').strip()}".strip()
    return full_name or user.hemis_id or f"Student {user.id}"


def _read_file_bytes(file_field):
    if not file_field:
        return None
    try:
        file_field.open("rb")
        return file_field.read()
    except Exception:
        return None
    finally:
        try:
            file_field.close()
        except Exception:
            pass


def _best_result_tuple(result):
    return (
        float(result.percent or 0),
        result.finished_at or result.created_at,
        result.created_at,
        result.id,
    )


def _candidate_tuple(candidate):
    certificate = candidate["certificate"]
    return (
        float(candidate["avg_percent"] or 0),
        certificate.completed_at,
        certificate.id,
    )


def _manual_certificate_soha(certificate):
    soha = (certificate.soha or "").strip()
    return soha or None


def _platform_certificate_label(certificate):
    course_title = ""
    if getattr(certificate, "course", None):
        course_title = (certificate.course.title or "").strip()
    if not course_title:
        course_title = (certificate.soha or "").strip() or "Sertifikat"
    return f"eLearn ({course_title})"


def build_group_certificate_report_data(*, group, request=None, now=None, window_days=DEFAULT_REPORT_WINDOW_DAYS):
    now = now or timezone.now()
    cutoff = now - timedelta(days=window_days)

    students = list(
        Users.objects.filter(role="student", group=group)
        .select_related("group")
        .order_by("first_name", "last_name", "hemis_id", "id")
    )
    student_ids = [student.id for student in students]

    if not student_ids:
        return {
            "group": {"id": group.id, "name": group.name},
            "generated_at": now,
            "cutoff": cutoff,
            "window_days": window_days,
            "rows": [],
        }

    certificates = list(
        Certificate.objects.filter(
            user_id__in=student_ids,
            course__isnull=False,
            completed_at__gte=cutoff,
        )
        .select_related("user", "user__group", "course", "course__category")
        .prefetch_related("course__teacher")
        .order_by("-completed_at", "-id")
    )
    manual_certificates = list(
        Certificate.objects.filter(
            user_id__in=student_ids,
            course__isnull=True,
            completed_at__gte=cutoff,
        )
        .select_related("user", "user__group")
        .order_by("completed_at", "id")
    )

    course_ids = sorted({certificate.course_id for certificate in certificates if certificate.course_id})
    best_result_map = {}

    if course_ids:
        results = QuizResult.objects.filter(
            user_id__in=student_ids,
            quiz__section__course_id__in=course_ids,
        ).select_related("quiz", "quiz__section")

        for result in results:
            section = getattr(result.quiz, "section", None)
            if not section:
                continue
            key = (result.user_id, section.course_id, section.id)
            current = best_result_map.get(key)
            if not current or _best_result_tuple(result) > _best_result_tuple(current):
                best_result_map[key] = result

    course_score_map = defaultdict(list)
    for (user_id, course_id, _section_id), result in best_result_map.items():
        course_score_map[(user_id, course_id)].append(float(result.percent or 0))

    best_certificate_by_user = {}
    for certificate in certificates:
        score_values = course_score_map.get((certificate.user_id, certificate.course_id)) or []
        avg_percent = round(sum(score_values) / len(score_values), 2) if score_values else 0.0
        candidate = {
            "certificate": certificate,
            "avg_percent": avg_percent,
        }
        current = best_certificate_by_user.get(certificate.user_id)
        if not current or _candidate_tuple(candidate) > _candidate_tuple(current):
            best_certificate_by_user[certificate.user_id] = candidate

    manual_sohas_by_user = defaultdict(list)
    for certificate in manual_certificates:
        soha = _manual_certificate_soha(certificate)
        if soha:
            manual_sohas_by_user[certificate.user_id].append(soha)

    rows = []
    for student in students:
        candidate = best_certificate_by_user.get(student.id)
        course_titles = []
        if candidate and candidate["certificate"].course:
            course_titles.append(_platform_certificate_label(candidate["certificate"]))
        course_titles.extend(manual_sohas_by_user.get(student.id) or [])
        course_title_label = "\n".join(course_titles) if course_titles else "-"

        if not candidate:
            rows.append(
                {
                    "student_id": student.id,
                    "student_name": _student_full_name(student),
                    "course_title": course_title_label,
                    "avg_percent": None,
                    "avg_percent_label": "-",
                    "certificate_id": None,
                    "completed_at": None,
                    "qr_image_bytes": None,
                }
            )
            continue

        certificate = ensure_certificate_assets(
            candidate["certificate"],
            request=request,
            generate_pdf_if_missing=False,
            force_qr=not bool(candidate["certificate"].qr_code_image),
        )

        rows.append(
            {
                "student_id": student.id,
                "student_name": _student_full_name(student),
                "course_title": course_title_label,
                "avg_percent": candidate["avg_percent"],
                "avg_percent_label": f"{candidate['avg_percent']:.2f}%",
                "certificate_id": certificate.id,
                "completed_at": certificate.completed_at,
                "qr_image_bytes": _read_file_bytes(certificate.qr_code_image),
            }
        )

    return {
        "group": {"id": group.id, "name": group.name},
        "generated_at": now,
        "cutoff": cutoff,
        "window_days": window_days,
        "rows": rows,
    }


def build_group_certificate_report_docx(*, group, request=None, now=None, window_days=DEFAULT_REPORT_WINDOW_DAYS):
    report_data = build_group_certificate_report_data(
        group=group,
        request=request,
        now=now,
        window_days=window_days,
    )

    document = Document()
    normal_style = document.styles["Normal"]
    normal_style.font.name = "Arial"
    normal_style.font.size = Pt(10)

    section = document.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = section.page_height, section.page_width

    title = document.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_run = title.add_run("Guruh bo'yicha eng yuqori natijali kurslar")
    title_run.bold = True
    title_run.font.size = Pt(14)

    generated_at = timezone.localtime(report_data["generated_at"])
    subtitle = document.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.add_run(
        f"Guruh: {report_data['group']['name']} | Oxirgi {report_data['window_days']} kun | "
        f"Hisobot vaqti: {generated_at.strftime('%d.%m.%Y %H:%M')}"
    )

    summary = document.add_paragraph()
    summary.add_run(f"Jami studentlar: {len(report_data['rows'])}").bold = True

    table = document.add_table(rows=1, cols=4)
    table.style = "Table Grid"

    headers = ["Kursant", "Eng yuqori kurs", "O'rtacha foiz", "QR kod"]
    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.text = header
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        paragraph = cell.paragraphs[0]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if paragraph.runs:
            paragraph.runs[0].bold = True

    for row in report_data["rows"]:
        cells = table.add_row().cells
        cells[0].text = row["student_name"]
        cells[1].text = row["course_title"]
        cells[2].text = row["avg_percent_label"]
        cells[3].text = "-"

        cells[0].vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        cells[1].vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        cells[2].vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        cells[3].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

        cells[2].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        cells[3].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER

        if row["qr_image_bytes"]:
            cells[3].text = ""
            qr_paragraph = cells[3].paragraphs[0]
            qr_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            qr_run = qr_paragraph.add_run()
            qr_run.add_picture(BytesIO(row["qr_image_bytes"]), width=Inches(1.0))

    file_name = (
        f"group-{slugify(report_data['group']['name']) or f'group-{group.id}'}-"
        f"certificate-report-{generated_at.strftime('%Y%m%d')}.docx"
    )
    buffer = BytesIO()
    document.save(buffer)

    return {
        "content": buffer.getvalue(),
        "file_name": file_name,
        "report_data": report_data,
    }
