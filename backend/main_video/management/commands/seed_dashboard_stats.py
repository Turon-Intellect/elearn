import random
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction
from main_video.models import Users, Course, ActivityEvent

class Command(BaseCommand):
    help = "Dashbord statistikasi uchun so'nggi 15 kunlik taxminiy (random) ma'lumotlarni qo'shadi"

    @transaction.atomic
    def handle(self, *args, **kwargs):
        self.stdout.write("Dashbord statistikasini to'ldirish boshlandi...")

        # Tizimdagi faol talabalar va bloklanmagan kurslarni olamiz
        students = list(Users.objects.filter(role='student', is_active=True))
        courses = list(Course.objects.filter(is_blocked=False))

        if not students:
            self.stdout.write(self.style.ERROR("Xatolik: Tizimda faol talabalar topilmadi! Kamida bir nechta talaba qo'shing."))
            return

        if not courses:
            self.stdout.write(self.style.WARNING("Ogohlantirish: Kurslar topilmadi. Faqat login statistikasi qo'shiladi."))

        now = timezone.now()
        
        # Oxirgi 15 kundan bugungacha aylanib chiqamiz
        for day_offset in range(15, -1, -1):
            current_date = now - timedelta(days=day_offset)
            
            # Har bir kun uchun 20 dan 70 tagacha talaba (agar bazada shuncha talaba bo'lsa)
            min_st = min(20, len(students))
            max_st = min(70, len(students))
            daily_users_count = random.randint(min_st, max_st)
            
            daily_students = random.sample(students, daily_users_count)
            
            for student in daily_students:
                # Har bir talaba kunda 1 dan 3 martagacha kirgan bo'lsin
                login_count = random.randint(1, 3)
                
                for _ in range(login_count):
                    # Soat 08:00 dan 23:59 gacha bo'lgan ixtiyoriy vaqt
                    event_time = current_date.replace(
                        hour=random.randint(8, 23), 
                        minute=random.randint(0, 59),
                        second=random.randint(0, 59)
                    )
                    
                    # 1. Login logini yaratish
                    login_event = ActivityEvent.objects.create(
                        user=student,
                        role_snapshot=student.role,
                        event_type="login",
                        source="backend",
                        page="auth/login",
                        status="online"
                    )
                    # `auto_now_add` cheklovini aylanib o'tib, vaqtni orqaga qaytarib saqlaymiz:
                    ActivityEvent.objects.filter(pk=login_event.pk).update(created_at=event_time)

                    # 2. Kursga kirish logini yaratish (agar kurslar mavjud bo'lsa)
                    if courses:
                        random_course = random.choice(courses)
                        course_event = ActivityEvent.objects.create(
                            user=student,
                            role_snapshot=student.role,
                            event_type="course_open",
                            source="backend",
                            page="course_detail",
                            status="viewing",
                            course=random_course,
                            metadata={"course_title": random_course.title}
                        )
                        # Kursga kirish vaqti logindan 1-10 minut o'tib bo'lgan deb belgilaymiz
                        ActivityEvent.objects.filter(pk=course_event.pk).update(
                            created_at=event_time + timedelta(minutes=random.randint(1, 10))
                        )

            self.stdout.write(f"{current_date.strftime('%Y-%m-%d')} sanasiga {daily_users_count} ta talabaning ma'lumoti qo'shildi.")

        self.stdout.write(self.style.SUCCESS("Muvaffaqiyatli yakunlandi! Dashbordni tekshirib ko'rishingiz mumkin."))
