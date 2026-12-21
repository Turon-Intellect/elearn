from io import BytesIO
from mimetypes import guess_extension
from pathlib import Path
from urllib.parse import urljoin

import qrcode
from PIL import Image, ImageDraw, ImageFont
from django.conf import settings
from django.core.files.base import ContentFile
from django.urls import NoReverseMatch, reverse
from django.utils import timezone
from django.utils.text import slugify


class CertificateUploadError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def certificate_serial_number(certificate):
    return f"CERT-{certificate.id:06d}" if certificate.id else "CERT-DRAFT"


def _configured_public_base_url():
    return str(getattr(settings, "CERTIFICATE_PUBLIC_BASE_URL", "") or "").strip().rstrip("/")


def _absolute_url(relative_url, request=None):
    base_url = _configured_public_base_url()
    if base_url:
        return urljoin(f"{base_url}/", relative_url.lstrip("/"))

    if request is not None:
        return request.build_absolute_uri(relative_url)
    return relative_url


def build_certificate_public_url(certificate, request=None):
    # QR code should always open the certificate file directly.
    # The token stays stable even if the underlying file is replaced later.
    return build_certificate_public_file_url(certificate, request=request)


def build_certificate_qr_payload_url(certificate, request=None):
    try:
        relative_url = reverse("certificate-public", kwargs={"public_token": str(certificate.public_token)})
    except NoReverseMatch:
        relative_url = f"/api/certificates/public/{certificate.public_token}/"
    return _absolute_url(relative_url, request=request)


def build_certificate_public_file_url(certificate, request=None):
    try:
        relative_url = reverse("certificate-public-file", kwargs={"public_token": str(certificate.public_token)})
    except NoReverseMatch:
        relative_url = f"/api/certificates/public/{certificate.public_token}/file/"
    return _absolute_url(relative_url, request=request)


def validate_certificate_file(uploaded_file):
    if not uploaded_file:
        raise CertificateUploadError("Sertifikat fayli yuborilmadi.", status_code=400)

    file_name = str(getattr(uploaded_file, "name", "") or "").strip()
    if not file_name:
        raise CertificateUploadError("Sertifikat fayli nomi topilmadi.", status_code=400)


def _uploaded_file_extension(uploaded_file):
    suffix = Path(getattr(uploaded_file, "name", "") or "").suffix.lower()
    if suffix:
        return suffix

    content_type = str(getattr(uploaded_file, "content_type", "") or "").lower()
    if content_type:
        guessed_extension = guess_extension(content_type, strict=False)
        if guessed_extension:
            return guessed_extension

    return ".bin"


def build_certificate_file_name(certificate, uploaded_file):
    student_slug = slugify(certificate.student_name or certificate.user.hemis_id) or "student"
    source_name = Path(getattr(uploaded_file, "name", "certificate")).stem
    source_slug = slugify(source_name) or "certificate"
    extension = _uploaded_file_extension(uploaded_file)
    return f"certificates/files/{certificate_serial_number(certificate).lower()}-{student_slug}-upload-{source_slug}{extension}"


def build_certificate_qr_name(certificate):
    student_slug = slugify(certificate.student_name or certificate.user.hemis_id) or "student"
    return f"{certificate_serial_number(certificate).lower()}-{student_slug}.png"


def build_generated_certificate_file_name(certificate):
    student_slug = slugify(certificate.student_name or certificate.user.hemis_id) or "student"
    return f"certificates/files/{certificate_serial_number(certificate).lower()}-{student_slug}-generated.pdf"


def is_generated_certificate_file(certificate):
    file_field = getattr(certificate, "pdf", None)
    file_name = str(getattr(file_field, "name", "") or "").strip().lower()
    if not file_name:
        return False
    return file_name == build_generated_certificate_file_name(certificate).lower()


def has_uploaded_certificate_file(certificate):
    file_field = getattr(certificate, "pdf", None)
    file_name = str(getattr(file_field, "name", "") or "").strip()
    if not file_name:
        return False
    return not is_generated_certificate_file(certificate)


def save_certificate_file(certificate, uploaded_file):
    validate_certificate_file(uploaded_file)

    if certificate.pdf and certificate.pdf.name:
        try:
            certificate.pdf.close()
        except Exception:
            pass
        certificate.pdf.delete(save=False)

    file_name = build_certificate_file_name(certificate, uploaded_file)
    certificate.pdf.save(file_name, uploaded_file, save=False)
    certificate.save(update_fields=["pdf"])
    return certificate


save_certificate_pdf = save_certificate_file


def save_certificate_qr_code(certificate, request=None, force=False):
    if certificate.qr_code_image and not force:
        return certificate

    public_url = build_certificate_qr_payload_url(certificate, request=request)

    qr = qrcode.QRCode(version=1, box_size=8, border=2)
    qr.add_data(public_url)
    qr.make(fit=True)
    image = qr.make_image(fill_color="black", back_color="white")

    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)

    if certificate.qr_code_image and certificate.qr_code_image.name:
        try:
            certificate.qr_code_image.close()
        except Exception:
            pass
        certificate.qr_code_image.delete(save=False)

    certificate.qr_code_image.save(
        build_certificate_qr_name(certificate),
        ContentFile(buffer.getvalue()),
        save=False,
    )
    certificate.save(update_fields=["qr_code_image"])
    return certificate


def _font_candidates(bold=False):
    configured_attr = "CERTIFICATE_FONT_BOLD_PATH" if bold else "CERTIFICATE_FONT_PATH"
    configured = str(getattr(settings, configured_attr, "") or "").strip()

    candidates = []
    if configured:
        candidates.append(configured)

    if bold:
        candidates.extend(
            [
                "C:/Windows/Fonts/arialbd.ttf",
                "C:/Windows/Fonts/calibrib.ttf",
                "C:/Windows/Fonts/tahomabd.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
                "/Library/Fonts/Arial Bold.ttf",
            ]
        )
    else:
        candidates.extend(
            [
                "C:/Windows/Fonts/arial.ttf",
                "C:/Windows/Fonts/calibri.ttf",
                "C:/Windows/Fonts/tahoma.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
                "/Library/Fonts/Arial.ttf",
            ]
        )

    seen = set()
    for candidate in candidates:
        if not candidate or candidate in seen:
            continue
        seen.add(candidate)
        if Path(candidate).exists():
            yield candidate


def _load_font(size, bold=False):
    for candidate in _font_candidates(bold=bold):
        try:
            return ImageFont.truetype(candidate, size=size)
        except Exception:
            continue
    return ImageFont.load_default()


def _measure_text(draw, text, font):
    left, top, right, bottom = draw.textbbox((0, 0), str(text or ""), font=font)
    return right - left, bottom - top


def _wrap_text(draw, text, font, max_width):
    text = str(text or "").strip()
    if not text:
        return []

    words = text.split()
    lines = []
    current = words[0]

    for word in words[1:]:
        candidate = f"{current} {word}"
        width, _ = _measure_text(draw, candidate, font)
        if width <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word

    lines.append(current)
    return lines


def _fit_line(draw, text, font, max_width):
    text = str(text or "")
    width, _ = _measure_text(draw, text, font)
    if width <= max_width:
        return text

    trimmed = text.rstrip()
    suffix = "..."
    while trimmed:
        trimmed = trimmed[:-1].rstrip()
        candidate = f"{trimmed}{suffix}"
        width, _ = _measure_text(draw, candidate, font)
        if width <= max_width:
            return candidate
    return suffix


def _draw_wrapped_text(draw, text, x, y, max_width, font, fill, max_lines=None, line_gap=10):
    lines = _wrap_text(draw, text, font, max_width) or [""]

    if max_lines and len(lines) > max_lines:
        kept = lines[:max_lines]
        kept[-1] = _fit_line(draw, " ".join(lines[max_lines - 1:]), font, max_width)
        lines = kept

    _, line_height = _measure_text(draw, "Ag", font)
    current_y = y
    for line in lines:
        draw.text((x, current_y), line, font=font, fill=fill)
        current_y += line_height + line_gap
    return current_y


def _draw_centered_text(draw, text, center_x, y, font, fill):
    width, _ = _measure_text(draw, text, font)
    draw.text((center_x - (width / 2), y), text, font=font, fill=fill)


def _format_certificate_date(value):
    if not value:
        return "-"
    if hasattr(value, "tzinfo"):
        value = timezone.localtime(value) if value.tzinfo else value
    if hasattr(value, "strftime"):
        return value.strftime("%d.%m.%Y")
    return str(value)


def _open_saved_qr_image(certificate):
    if not certificate.qr_code_image:
        return None

    try:
        certificate.qr_code_image.open("rb")
        image = Image.open(certificate.qr_code_image)
        image.load()
        converted = image.convert("RGB")
        image.close()
        try:
            certificate.qr_code_image.close()
        except Exception:
            pass
        return converted
    except Exception:
        return None


def _render_certificate_pdf_page(certificate, request=None):
    width, height = 1600, 1131
    background = Image.new("RGB", (width, height), "#f7f1e4")
    draw = ImageDraw.Draw(background)

    outer_border = "#bf9a46"
    inner_border = "#254336"
    accent = "#7c5c12"
    text_main = "#1f2937"
    text_soft = "#4b5563"

    draw.rounded_rectangle((32, 32, width - 32, height - 32), radius=28, outline=outer_border, width=8, fill="#fcfaf4")
    draw.rounded_rectangle((74, 74, width - 74, height - 74), radius=22, outline=inner_border, width=3)

    title_font = _load_font(72, bold=True)
    subtitle_font = _load_font(28)
    name_font = _load_font(52, bold=True)
    section_title_font = _load_font(24, bold=True)
    body_font = _load_font(26)
    small_font = _load_font(20)

    _draw_centered_text(draw, "SERTIFIKAT", width / 2, 126, title_font, accent)
    _draw_centered_text(
        draw,
        "Ushbu sertifikat quyidagi o'quv dasturi muvaffaqiyatli yakunlanganini tasdiqlaydi",
        width / 2,
        226,
        subtitle_font,
        text_soft,
    )

    student_name = (certificate.student_name or "").strip() or certificate.user.hemis_id
    _draw_centered_text(draw, student_name, width / 2, 318, name_font, text_main)
    draw.line((430, 392, width - 430, 392), fill=outer_border, width=3)

    course_title = certificate.course.title if certificate.course else (certificate.soha or "Sertifikat")
    category_title = certificate.category.title if certificate.category else (certificate.soha or "-")
    teachers = ", ".join(
        f"{teacher.first_name} {teacher.last_name}".strip()
        for teacher in (certificate.course.teacher.all() if certificate.course else [])
    ) or "-"
    source_title = certificate.qayerdan_oldi or "Platforma"
    reason_title = certificate.nima_uchun_oldi or "Kursni muvaffaqiyatli tamomlagani uchun"
    completed_text = _format_certificate_date(certificate.completed_at)
    qr_target = build_certificate_qr_payload_url(certificate, request=request)

    left_x = 170
    right_x = 860
    top_y = 460
    block_width = 520

    draw.text((left_x, top_y), "Kurs", font=section_title_font, fill=accent)
    _draw_wrapped_text(draw, course_title, left_x, top_y + 42, block_width, body_font, text_main, max_lines=3)

    draw.text((left_x, top_y + 162), "Kategoriya", font=section_title_font, fill=accent)
    _draw_wrapped_text(draw, category_title, left_x, top_y + 204, block_width, body_font, text_main, max_lines=2)

    draw.text((left_x, top_y + 308), "Berilgan sana", font=section_title_font, fill=accent)
    draw.text((left_x, top_y + 350), completed_text, font=body_font, fill=text_main)

    draw.text((right_x, top_y), "O'qituvchi", font=section_title_font, fill=accent)
    _draw_wrapped_text(draw, teachers, right_x, top_y + 42, block_width, body_font, text_main, max_lines=3)

    draw.text((right_x, top_y + 162), "Manba", font=section_title_font, fill=accent)
    _draw_wrapped_text(draw, source_title, right_x, top_y + 204, block_width, body_font, text_main, max_lines=2)

    draw.text((right_x, top_y + 308), "Sabab", font=section_title_font, fill=accent)
    _draw_wrapped_text(draw, reason_title, right_x, top_y + 350, block_width, body_font, text_main, max_lines=3)

    serial_text = certificate_serial_number(certificate)
    draw.rounded_rectangle((160, 892, 620, 1030), radius=20, outline=outer_border, width=2, fill="#fffdf8")
    draw.text((194, 930), "Sertifikat raqami", font=small_font, fill=text_soft)
    draw.text((194, 962), serial_text, font=body_font, fill=text_main)

    qr_image = _open_saved_qr_image(certificate)
    if qr_image:
        qr_size = 220
        qr_image = qr_image.resize((qr_size, qr_size))
        background.paste(qr_image, (1110, 820))
        draw.rounded_rectangle((1086, 796, 1364, 1074), radius=18, outline=outer_border, width=2)
        draw.text((1388, 842), "QR kodni skaner qiling", font=section_title_font, fill=accent)
        _draw_wrapped_text(
            draw,
            "Kod ochilganda sertifikat fayli yoki uning public sahifasi ko'rinadi.",
            1388,
            886,
            170,
            small_font,
            text_soft,
            max_lines=4,
            line_gap=8,
        )
    else:
        draw.text((1110, 860), "QR tayyor emas", font=section_title_font, fill=accent)

    draw.text((160, 1065), f"Tekshirish havolasi: {qr_target}", font=small_font, fill=text_soft)
    return background


def generate_certificate_pdf(certificate, request=None, force=False):
    if certificate.pdf and certificate.pdf.name and not force:
        return certificate

    save_certificate_qr_code(certificate, request=request, force=force or not bool(certificate.qr_code_image))
    pdf_page = _render_certificate_pdf_page(certificate, request=request)

    buffer = BytesIO()
    pdf_page.save(buffer, format="PDF", resolution=150.0)
    buffer.seek(0)

    if certificate.pdf and certificate.pdf.name:
        try:
            certificate.pdf.close()
        except Exception:
            pass
        certificate.pdf.delete(save=False)

    certificate.pdf.save(
        build_generated_certificate_file_name(certificate),
        ContentFile(buffer.getvalue()),
        save=False,
    )
    certificate.save(update_fields=["pdf"])
    return certificate


def ensure_certificate_assets(certificate, request=None, generate_pdf_if_missing=True, force_qr=False):
    if not certificate.qr_code_image or force_qr:
        save_certificate_qr_code(certificate, request=request, force=True)

    if generate_pdf_if_missing and not certificate.pdf:
        generate_certificate_pdf(certificate, request=request, force=False)

    return certificate
