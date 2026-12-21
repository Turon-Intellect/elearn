"""Idempotent, isolated demonstration subset; never removes legacy records."""
import os
import uuid
from datetime import timedelta
from pathlib import Path
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction, connection
from django.utils import timezone
from main_video.models import Users, Group, Category, Course, Section, Video, LessonResource, Quiz, Question, QuizResult, VideoProgress, CourseProgress, Missiya, Vazifa_bajarish, UserPlatformCredential
from intellect.models import CourseAudience, StaffScope, MaterialPublication, LegalCase, CaseSubmission, StudyPlan, StudyTask, ExamSession, ProctoringEvent, AssignmentPolicy

def pdf_bytes(title):
    text = f"BT /F1 20 Tf 55 760 Td ({title}) Tj 0 -35 Td /F1 12 Tf (Offline educational demonstration material.) Tj ET".encode("ascii")
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>", b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", b"<< /Length " + str(len(text)).encode() + b" >>\nstream\n" + text + b"\nendstream"]
    output, positions = bytearray(b"%PDF-1.4\n"), [0]
    for n, content in enumerate(objects, 1):
        positions.append(len(output)); output.extend(f"{n} 0 obj\n".encode() + content + b"\nendobj\n")
    start = len(output)
    output.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for pos in positions[1:]:
        output.extend(f"{pos:010d} 00000 n \n".encode())
    output.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode())
    return bytes(output)

class Command(BaseCommand):
    help = "Create the isolated Intellekt demo subset; keep existing data and passwords."
    @transaction.atomic
    def handle(self, *args, **options):
        if not getattr(settings, "DEMO_MODE", False) or not settings.DEBUG:
            raise CommandError("Seed faqat DEBUG va DEMO_MODE muhitida ishlaydi.")
        password = os.environ.get("DEMO_SEED_PASSWORD", "IntellektDemo123!")
        def account(name, role, **extra):
            obj, created = Users.objects.get_or_create(hemis_id=name, defaults={"username": name, "role": role, **extra})
            if created:
                obj.set_password(password); obj.save(update_fields=["password"])
            return obj
        admin = account("int-admin", "admin", is_staff=True, is_superuser=True, first_name="Demo", last_name="Administrator")
        teachers = [account(f"int-teacher-{i}", "teacher", first_name=f"Ustoz {i}", last_name="O‘quv namuna") for i in (1, 2)]
        leader = account("int-leader", "leader", first_name="Rahbar", last_name="O‘quv namuna")
        groups = [Group.objects.get_or_create(name=f"Intellekt demo {i}")[0] for i in (1, 2, 3)]
        StaffScope.objects.get_or_create(user=leader)[0].groups.set(groups[:2])
        StaffScope.objects.get_or_create(user=teachers[0])[0].groups.set(groups[:2])
        StaffScope.objects.get_or_create(user=teachers[1])[0].groups.set(groups[2:])
        students = [account(f"int-student-{i:02d}", "student", group=groups[(i-1)//8], first_name=f"Kursant {i:02d}", last_name="Demo") for i in range(1, 25)]
        local_video = Path(settings.MEDIA_ROOT) / "intellect_demo" / "lesson.webm"
        if not local_video.exists():
            import cv2
            import numpy as np
            local_video.parent.mkdir(parents=True, exist_ok=True)
            writer = cv2.VideoWriter(str(local_video), cv2.VideoWriter_fourcc(*"VP80"), 10, (640, 360))
            if not writer.isOpened():
                raise CommandError("Demo video yaratilmadi: VP8 kodlovchi mavjud emas.")
            for frame in range(40):
                canvas = np.full((360, 640, 3), (50, 30, 20), dtype=np.uint8)
                cv2.putText(canvas, "E-LEARNING INTELLEKT", (65, 155), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
                cv2.putText(canvas, "Offline educational demo", (95, 205), cv2.FONT_HERSHEY_SIMPLEX, .7, (220, 200, 180), 1)
                writer.write(canvas)
            writer.release()
        for i, title in enumerate(("Tarmoq xavfsizligi", "Axborot bilan ishlash", "Raqamli savodxonlik")):
            category, _ = Category.objects.get_or_create(title="Intellekt demo: " + title)
            course, _ = Course.objects.get_or_create(title="Intellekt demo: " + title, category=category, defaults={"author": "O‘quv namuna", "small_description": "Yopiq tarmoqdagi taqdimot kursi.", "is_blocked": False})
            course.teacher.add(teachers[0] if i < 2 else teachers[1])
            CourseAudience.objects.get_or_create(course=course)[0].groups.add(groups[i])
            assigned = students[i*8:(i+1)*8]
            for topic in range(1, 3):
                section, _ = Section.objects.get_or_create(course=course, title=f"{topic}. {title}: asosiy tushunchalar", defaults={"small_description": "Demo mavzu", "is_blocked": False, "order": topic})
                video, _ = Video.objects.get_or_create(section=section, title=f"{title} — {topic}-dars", defaults={"video_file": "intellect_demo/lesson.webm"})
                for kind, material_title in (("lecture", "Ma’ruza matni"), ("presentation", "Mavzu prezentatsiyasi"), ("literature", "Foydali adabiyot")):
                    material, created = LessonResource.objects.get_or_create(video=video, kind=kind, title=f"{material_title}: {title} {topic}", defaults={"lecture_text": f"{title}.\nBu o‘quv namunasi. Axborotga kirishda vakolat, zaruriyat va qayd yuritish tamoyillarini muhokama qiling.\nSavol: ruxsatlar qanday tekshiriladi?" if kind == "lecture" else ""})
                    if created and kind != "lecture":
                        material.file.save(f"demo-{i}-{topic}-{kind}.pdf" if kind == "presentation" else f"demo-{i}-{topic}.txt", ContentFile(pdf_bytes(f"Intellekt topic {i+1}.{topic}") if kind == "presentation" else "O‘quv adabiyoti: lokal konspekt.\nRuxsatlarni tekshirish, zaxira nusxa va xavfsiz ishlash bo‘yicha mashq.".encode()), save=True)
                    MaterialPublication.objects.get_or_create(resource=material, defaults={"author": teachers[0] if i < 2 else teachers[1], "status": "published", "published_at": timezone.now(), "description": "Lokal o‘quv materiali; tashqi xizmat talab qilinmaydi."})
                quiz, _ = Quiz.objects.get_or_create(section=section, defaults={"is_blocked": False, "questions_count": 4, "time_limit": 10})
                questions = [("Hisobga kirishda eng to‘g‘ri amal?", "Shaxsiy autentifikator bilan tasdiqlash", "Parolni tarqatish", "Begona hisobga kirish", "Tekshiruvni chetlab o‘tish"), ("Shubhali hodisaga qanday yondashiladi?", "Vakolatli xodim tekshiradi", "Avtomatik aybdor deb hisoblanadi", "Qayd o‘chiriladi", "Hamma bilan bo‘lishiladi"), ("Zaxira nusxa qayerda saqlanadi?", "Vakolat bilan cheklangan omborda", "Ochiq umumiy havolada", "Noma’lum xizmatda", "Faqat xotirada"), ("Materialga kirish nima bilan tekshiriladi?", "Serverdagi auditoriya ruxsati", "Faqat tugma rangi", "Fayl nomi", "Tasodifiy ID")]
                for q, a, b, c, d in questions:
                    Question.objects.get_or_create(quiz=quiz, question=q, defaults={"option1": a, "option2": b, "option3": c, "option4": d, "correct_answer": "1"})
                for n, student in enumerate(assigned):
                    VideoProgress.objects.get_or_create(user=student, video=video, defaults={"is_completed": True})
                    CourseProgress.objects.get_or_create(user=student, course=course)
                    if not QuizResult.objects.filter(user=student, quiz=quiz).exists():
                        for attempt in range(3):
                            score = (25, 50, 75, 100)[(n + topic + attempt) % 4]
                            QuizResult.objects.create(user=student, quiz=quiz, total_questions=4, correct_answers=score//25, percent=score, is_passed=score >= 60, started_at=timezone.now() - timedelta(minutes=20), finished_at=timezone.now() - timedelta(minutes=10))
                assignment, _ = Missiya.objects.get_or_create(section=section, description=f"O‘quv mashqi: {title} uchun xavfsiz ish tartibini yozing.")
                AssignmentPolicy.objects.get_or_create(assignment=assignment, defaults={"author": teachers[0] if i < 2 else teachers[1], "due_at": timezone.now() + timedelta(days=2)})
                for student in assigned[:4]:
                    Vazifa_bajarish.objects.get_or_create(user=student, missiya=assignment, defaults={"description": "Vakolat tekshiriladi, hodisa qayd etiladi va mas’ulga yuboriladi.", "score": 80, "is_approved": True})
                case, _ = LegalCase.objects.get_or_create(course=course, title=f"O‘quv keys: {title} {topic}", defaults={"section": section, "description": "Xodimga uning vazifasiga kirmaydigan hujjat yuborildi. Uni tarqatishdan oldin qanday harakat qilishi kerak? Vaziyat o‘quv mashqi sifatida berilgan.", "questions": ["Qanday ma’lumotlar va vakolatlar tekshiriladi?", "Hodisa qanday qayd etiladi va kimga xabar qilinadi?"], "author": teachers[0] if i < 2 else teachers[1], "is_published": True, "is_demo": True})
                CaseSubmission.objects.get_or_create(case=case, student=assigned[0], defaults={"answer": "Vakolat va topshiriq tekshiriladi; hujjat tarqatilmaydi, mas’ul xodimga xabar qilinadi."})
                exam, created = ExamSession.objects.get_or_create(id=uuid.uuid5(uuid.NAMESPACE_URL, f"intellekt-demo-exam:{quiz.pk}"), defaults={"user": assigned[0], "source": "section", "source_id": quiz.pk, "course": course, "question_ids": list(quiz.questions.values_list("pk", flat=True)), "status": "submitted", "started_at": timezone.now() - timedelta(minutes=30), "deadline": timezone.now() - timedelta(minutes=20), "ended_at": timezone.now() - timedelta(minutes=25), "result": {"percent": 50, "correct_answers": 2, "total_questions": 4}})
                ProctoringEvent.objects.get_or_create(event_id=uuid.uuid5(uuid.NAMESPACE_URL, f"intellekt-demo-event:{quiz.pk}"), defaults={"exam": exam, "user": assigned[0], "event_type": "window_blur", "source": "simulation", "occurred_at": exam.started_at + timedelta(minutes=1), "details": {"detail": "Demo simulyatsiya: test oynasi fokusini yo‘qotdi. Kamera ishlatilmagan."}})
            for student in assigned:
                monday = timezone.localdate() - timedelta(days=timezone.localdate().weekday())
                plan, _ = StudyPlan.objects.get_or_create(owner=student, title=f"Demo hafta: {title}", starts_on=monday, defaults={"ends_on": monday + timedelta(days=6), "period": "weekly", "course": course})
                for day in range(3):
                    start = timezone.now().replace(hour=10, minute=0, second=0, microsecond=0) + timedelta(days=monday.weekday() - timezone.localdate().weekday() + day)
                    StudyTask.objects.get_or_create(plan=plan, title=f"{day+1}. Mavzuni takrorlash", defaults={"description": "Konspektni o‘qing va testga tayyorlaning.", "course": course, "starts_at": start, "ends_at": start + timedelta(hours=1), "completed_at": timezone.now() if day == 0 else None})
        # Preserve legacy progress as explicit individual enrollment, never guess whole groups.
        for course_id in CourseProgress.objects.values_list("course_id", flat=True).distinct():
            audience, _ = CourseAudience.objects.get_or_create(course_id=course_id)
            audience.students.add(*CourseProgress.objects.filter(course_id=course_id, user__role="student").values_list("user_id", flat=True))
        # SQLite demo has main_video migrations disabled; encrypt old credential rows here as well.
        encrypted = 0
        with connection.cursor() as cursor:
            cursor.execute("SELECT id FROM main_video_userplatformcredential WHERE password <> '' AND password NOT LIKE 'enc:v1:%'")
            for (pk,) in cursor.fetchall():
                UserPlatformCredential.objects.get(pk=pk).save(update_fields=["password"])
                encrypted += 1
        self.stdout.write(self.style.SUCCESS(f"Intellekt demo tayyor: 1 admin, 2 o‘qituvchi, 1 rahbar, 24 kursant, 3 guruh. Eski ma’lumotlar saqlandi. Shifrlangan credential qatorlari: {encrypted}."))
