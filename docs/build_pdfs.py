"""Regenerate reviewer PDFs with ReportLab; no application data is read."""

import os
from pathlib import Path
import shutil

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle, PageBreak, KeepTogether


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf"
BLUE = colors.HexColor("#123b63")
TEAL = colors.HexColor("#007d82")
INK = colors.HexColor("#1b2f42")
PALE = colors.HexColor("#edf4f8")


def fonts():
    candidates = [Path(os.environ.get("REVIEW_FONT_PATH", "C:/Windows/Fonts/arial.ttf")),
                  Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")]
    regular = next((path for path in candidates if path.is_file()), None)
    if regular is None:
        raise RuntimeError("Provide a Unicode TTF through REVIEW_FONT_PATH.")
    bold = regular.with_name("arialbd.ttf" if regular.name.lower() == "arial.ttf" else "DejaVuSans-Bold.ttf")
    pdfmetrics.registerFont(TTFont("Review", str(regular)))
    pdfmetrics.registerFont(TTFont("ReviewBold", str(bold if bold.is_file() else regular)))


fonts()
STYLES = getSampleStyleSheet()
STYLES.add(ParagraphStyle("ReviewTitle", fontName="ReviewBold", fontSize=25, leading=31, textColor=BLUE, spaceAfter=10))
STYLES.add(ParagraphStyle("ReviewSub", fontName="Review", fontSize=11, leading=17, textColor=TEAL, spaceAfter=16))
STYLES.add(ParagraphStyle("ReviewHeading", fontName="ReviewBold", fontSize=13, leading=18, textColor=BLUE, spaceBefore=13, spaceAfter=7))
STYLES.add(ParagraphStyle("ReviewBody", fontName="Review", fontSize=10, leading=15, textColor=INK, spaceAfter=8))
STYLES.add(ParagraphStyle("ReviewSmall", fontName="Review", fontSize=8, leading=12, textColor=INK, spaceAfter=5))
STYLES.add(ParagraphStyle("ReviewCell", fontName="Review", fontSize=9, leading=13, textColor=INK))
STYLES.add(ParagraphStyle("ReviewWhite", parent=STYLES["ReviewCell"], fontName="ReviewBold", textColor=colors.white))


def p(text, style="ReviewBody"):
    return Paragraph(text, STYLES[style])


def heading(text):
    return p(text, "ReviewHeading")


def table(headers, rows, widths):
    cells = [[p(value, "ReviewWhite") for value in headers]]
    cells.extend([p(str(value), "ReviewCell") for value in row] for row in rows)
    result = Table(cells, colWidths=widths, repeatRows=1, hAlign="LEFT")
    result.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), BLUE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [PALE, colors.white]),
        ("LINEBELOW", (0, 0), (-1, 0), 0.5, BLUE),
        ("LINEBELOW", (0, 1), (-1, -1), 0.3, colors.HexColor("#dbe5ec")),
    ]))
    return result


def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor("#dbe5ec"))
    canvas.line(20 * mm, 18 * mm, 190 * mm, 18 * mm)
    canvas.setFont("Review", 8)
    canvas.setFillColor(colors.HexColor("#5c6f80"))
    canvas.drawString(20 * mm, 13 * mm, "E-LEARNING.UZ | Private taqdimot nusxasi | 21.12.2026")
    canvas.drawRightString(190 * mm, 13 * mm, str(doc.page))


def build(name, story):
    destination = OUTPUT / name
    doc = SimpleDocTemplate(str(destination), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                            topMargin=20 * mm, bottomMargin=25 * mm, title=name[:-4], author="E-LEARNING.UZ")
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    shutil.copy2(destination, ROOT / "docs" / name)


def technical():
    story = [p("E-LEARNING.UZ", "ReviewTitle"), p("Texnik hujjat | Hakamlar uchun manba kodi sharhi", "ReviewSub"),
        p("Loyiha video darslar, bilimlarni tekshirish, individual topshiriqlar va materiallar bilan ishlashni yagona ta'lim jarayoniga birlashtiradi. Taqdimot nusxasi sun'iy demo ma'lumotlaridan foydalanadi."),
        heading("1. Texnologiyalar"),
        table(["Qatlam", "Tarkib"], [
            ["Frontend", "React 19, Vite 7, Tailwind CSS, TanStack Query, Axios"],
            ["Backend", "Django 5.2, Django REST Framework, JWT, Channels"],
            ["Ma'lumotlar", "Demo: SQLite va lokal fayllar. Production profili: PostgreSQL va muhit sozlamalari."],
            ["Yuz tekshiruvi", "Lokal OpenCV YuNet / SFace; minimal kosinus o'xshashlik ko'rsatkichi 70%."],
        ], [105, 375]),
        heading("2. Asosiy modullar"),
        p("Kurs va mavzular, video progressi, mavzu va umumiy testlar, jonli test, server vaqtiga bog'langan sessiya, topshiriq va materiallar, natijalar va sertifikatlar."),
        p("Kursant profilida unga yoki guruhiga yuborilgan vazifa va materiallar ko'rsatiladi. Vazifa muddati va o'z javobining holati/bahosi ko'rinadi. Materialda ma'ruza matni, oldindan ko'rish, yuklab olish va tashqi havola mavjud."),
        heading("3. Rollar"),
        table(["Rol", "Ko'rinish va vazifalar"], [
            ["Administrator", "Tizim ma'lumotlari va vakolatlarni boshqarish."],
            ["O'qituvchi", "Biriktirilgan kurs, material, topshiriq va baholash."],
            ["Rahbar", "Biriktirilgan auditoriya bo'yicha ko'rish va monitoring."],
            ["Kursant", "O'ziga ochilgan dars, material, topshiriq va test sessiyalari."],
        ], [105, 375]), PageBreak(),
        p("Testga kirish va ma'lumotlar", "ReviewTitle"),
        heading("4. FaceID bilan kirish oqimi"),
        p("1. Server foydalanuvchi va testga ruxsatni tekshiradi.<br/>2. Namuna rasmi bo'lmasa test ochilmaydi; profilga o'tish taklif qilinadi.<br/>3. Kamera selfiei lokal namuna bilan solishtiriladi.<br/>4. Muvaffaqiyatli tekshiruv aynan foydalanuvchi, test turi va test ID'siga bog'lanadi.<br/>5. Ishlatilmagan tasdiq 5 daqiqa ichida bir marta sarflanib, sessiyaga bog'lanadi.<br/>6. Davom ettirish va qayta topshirish oldidan yangi FaceID talab qilinadi."),
        p("Login FaceID'si yoki oldingi test natijasi yangi test kirishini almashtirmaydi. Javoblarni saqlash va jonli testga ulanish serverda tekshiriladi. Oddiy polling har safar yangi selfie talab qilmaydi."),
        heading("5. Taqdimotdagi ma'lumotlar chegarasi"),
        p("Repositoryga ishchi baza, SQL backup, .env, operatsion kalit/parol, ichki server manzillari, haqiqiy media, yuz namunalari yoki proktor kadrlari kiritilmagan. Eski Git tarixi ko'chirilmagan."),
        p("Demo hisoblar, video, material, vazifa va natijalar lokal seed buyrug'i bilan yaratiladi. Namuna rasmlar va lokal kalitlar Git tomonidan e'tiborsiz qoldiriladi. Ommaviy model vaznlari alohida tayyorlash buyrug'i bilan olinadi."),
        heading("6. Sinov va amaliy chegaralar"),
        p("Tanlangan regressiya to'plami FaceID kirish, retake va resume, profil auditoriyasi, JWT/rol, proktor va jonli testni tekshiradi. Frontend testlari va build bajariladi. Aniq natijalar repositorydagi docs/VALIDATION.md faylida berilgan."),
        p("Yuz solishtirish 3D autentifikatsiya yoki jonlilik kafolati emas. Brauzer hodisasi yakuniy qoidabuzarlik xulosasi emas. Haqiqiy kamera bilan amaliy tekshiruv ushbu muhitda sandbox ruxsat xatosi sabab bajarilmagan. Portretga bog'liq ikki test fixture tarqatilmagani uchun ochiq skip qiladi."),
        heading("7. Ishga tushirish"),
        p("Python va frontend bog'liqliklarini o'rnatish, modelni tayyorlash hamda run.py orqali ishga tushirish buyruqlari README.md da berilgan. Production uchun alohida tasdiqlangan muhit qiymatlari talab qilinadi."),
    ]
    build("Texnik_hujjat.pdf", story)


def architecture():
    diagram = Drawing(480, 430)
    def box(x, y, width, height, title, subtitle, fill=PALE):
        diagram.add(Rect(x, y, width, height, rx=10, ry=10, fillColor=fill, strokeColor=colors.HexColor("#c5d7e3"), strokeWidth=1))
        diagram.add(String(x + width / 2, y + height - 24, title, fontName="ReviewBold", fontSize=11, fillColor=BLUE, textAnchor="middle"))
        diagram.add(String(x + width / 2, y + 17, subtitle, fontName="Review", fontSize=8.5, fillColor=INK, textAnchor="middle"))
    def arrow(x1, y1, x2, y2):
        diagram.add(Line(x1, y1, x2, y2, strokeColor=TEAL, strokeWidth=1.5))
        if y2 < y1:
            points = [x2-4, y2+7, x2+4, y2+7, x2, y2]
        elif x2 > x1:
            points = [x2-7, y2-4, x2-7, y2+4, x2, y2]
        else:
            points = [x2+7, y2-4, x2+7, y2+4, x2, y2]
        diagram.add(Polygon(points, fillColor=TEAL, strokeColor=TEAL))
    box(90, 350, 300, 65, "Private GitHub Organization", "Hakam: Read | Kod, README va hujjatlar")
    arrow(240, 350, 240, 318)
    diagram.add(String(245, 328, "clone / lokal tayyorlash", fontName="Review", fontSize=8, fillColor=INK))
    box(10, 230, 210, 80, "React / Vite", "Video, test, profil va materiallar")
    box(260, 230, 210, 80, "Django REST API", "JWT, rol, auditoriya va sessiya")
    arrow(220, 270, 260, 270)
    diagram.add(String(226, 284, "HTTP", fontName="Review", fontSize=8, fillColor=INK))
    arrow(365, 230, 365, 180)
    arrow(365, 205, 125, 205)
    arrow(125, 205, 125, 180)
    box(10, 100, 220, 80, "Ma'lumotlar bazasi", "Demo SQLite | Production PostgreSQL")
    box(260, 100, 210, 80, "Lokal fayl ombori", "Yuz namuna, material, video va dalil")
    arrow(365, 100, 365, 67)
    box(260, 0, 210, 65, "YuNet / SFace", "Lokal solishtirish | min. 70%")
    story = [p("Arxitektura sxemasi", "ReviewTitle"), p("E-LEARNING.UZ | Kod taqdimoti va lokal ishlash chegaralari", "ReviewSub"),
        diagram, Spacer(1, 12), heading("Asosiy oqim"),
        p("Autentifikatsiya va kurs ruxsati -> FaceID tasdig'i -> test sessiyasi -> javoblarni saqlash -> natija va inson tekshiruvi."),
        p("GitHub faqat manba kod va hujjatlarni tarqatadi. Runtime baza, namuna rasmlar, proktor kadrlari va kalitlar repositoryning bir qismi emas. Taqdimotda bularning o'rniga lokal yaratiladigan sun'iy demo yozuvlari ishlatiladi.", "ReviewSmall")]
    build("Arxitektura_sxemasi.pdf", story)


def estimate():
    story = [p("Smeta", "ReviewTitle"), p("To'ldirish uchun shablon | Tasdiqlangan xarajat emas", "ReviewSub"),
        p("Narxlar, mehnat soatlari, server parametrlari va moliyalashtirish shartlari berilmagan. Shu sabab ushbu hujjatda taxminiy raqamlar yoki asossiz jami summa keltirilmaydi."),
        table(["Ish / xarajat turi", "Miqdor / soat", "Birlik narxi", "Jami"], [
            ["Backend va API", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
            ["Frontend va interfeys", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
            ["Test va integratsiya", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
            ["Hujjat va taqdimot", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
            ["Server / saqlash / domen", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
            ["Texnik xizmat", "Kiritilmagan", "Kiritilmagan", "Hisoblanmagan"],
        ], [174, 102, 102, 102]),
        heading("To'ldirish uchun kerakli ma'lumotlar"),
        p("Ish hajmi va muddat; mas'ul mutaxassislar va stavka; server konfiguratsiyasi va foydalanish davri; litsenziya yoki xizmat xarajatlari; valyuta va QQS holati."),
        heading("Hisoblash tartibi"),
        p("Har bir satr summasi = tasdiqlangan miqdor x birlik narxi. Yakuniy jami faqat barcha kiritmalar tasdiqlangach hisoblanadi. Miqdor kiritilmagani xarajat nol ekanini anglatmaydi."),
        Spacer(1, 25), p("Loyiha egasi / mas'ul: ______________________________"),
        p("Tasdiqlash sanasi: ________________________________"),
    ]
    build("Smeta.pdf", story)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    technical()
    architecture()
    estimate()
    print("Created Texnik_hujjat.pdf, Arxitektura_sxemasi.pdf and Smeta.pdf")
