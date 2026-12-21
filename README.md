# E-LEARNING.UZ

Video darslar, testlar, individual topshiriqlar va o'quv materiallarini
boshqarish uchun ta'lim platformasi. Bu repository hakamlar uchun
**Private + Read-only** taqdimot nusxasidir.

## Loyiha tarkibi

```text
E-LEARNING-UZ/
├── README.md
├── backend/                 Django REST API va testlar
├── frontend/                React / Vite ilovasi
├── docs/
│   ├── Texnik_hujjat.pdf
│   ├── Arxitektura_sxemasi.pdf
│   ├── Smeta.pdf
│   ├── REVIEW_ACCESS.md
│   └── VALIDATION.md
├── screenshots/             Faqat ruxsat etilgan demo tasvirlari uchun
├── run.py
├── run.bat
├── .env.example
└── .gitignore
```

## Asosiy imkoniyatlar

- Kurs va mavzu bo'yicha video darslar, ko'rish ketma-ketligi va progress.
- Mavzu testlari, umumiy testlar, jonli test va serverdagi test sessiyasi.
- Har bir testga kirish yoki saqlangan testni davom ettirishdan oldin FaceID.
  Minimum kosinus o'xshashlik ko'rsatkichi 70%; namuna rasmi yo'q bo'lsa
  profilga yo'naltiriladi va test ochilmaydi.
- Kursant profilida yuborilgan vazifalar va materiallar, muddat va topshirish holati.
- Materiallarni ko'rish, yuklab olish, tashqi havola va ma'ruza matni.
- Administrator, o'qituvchi, rahbar va kursant uchun ruxsat bilan cheklangan ko'rinishlar.
- Natijalar, sertifikatlar, faoliyat/proktor hodisalari va inson tomonidan tekshirish.

FaceID YuNet/SFace yordamida lokal solishtirishdir; jonlilik yoki 3D biometrik
autentifikatsiya kafolati deb taqdim etilmaydi. Brauzer nazorati hodisalarni
qayd etadi; u operatsion tizimdagi barcha skrinshotlarni to'xtata olmaydi.

## Texnologiyalar va arxitektura

Frontend: React 19, Vite 7, Tailwind CSS, TanStack Query va Axios.
Backend: Django 5.2, Django REST Framework, JWT, Channels, OpenCV YuNet/SFace.
Demo: lokal SQLite va lokal fayllar. Production profili PostgreSQL va
muhit o'zgaruvchilaridan foydalanadi; production qiymatlari repositoryda yo'q.

Arxitektura va ma'lumot oqimi [PDF sxemada](docs/Arxitektura_sxemasi.pdf),
funksional tavsif [texnik hujjatda](docs/Texnik_hujjat.pdf) berilgan.
`Smeta.pdf` narx va mehnat soatlari berilmagani uchun **to'ldirish shabloni**;
u tasdiqlangan xarajat yoki tijorat taklifi emas.

## Windows'da ishga tushirish

Tekshirilgan muhit: Python 3.14.6 va Node.js 26.7.0.
Git, Python hamda Node.js/npm PATH orqali mavjud bo'lishi kerak.

```powershell
git clone https://github.com/Turon-Intellect/elearn.git
cd elearn
py -3.14 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-test.txt
cd frontend
npm ci
cd ..
backend/.venv/Scripts/python.exe backend/manage.py prepare_face_models
py -3.14 run.py
```

Modelni tayyorlash buyrug'i ommaviy OpenCV modellarini bir marta yuklaydi,
checksum va litsenziyani tekshiradi. So'ng oddiy ishga tushirish model yuklamaydi.
`run.py` demo sxemasini tayyorlaydi, sun'iy ma'lumotlarni yaratadi va frontendni yig'adi.

- Ilova: http://localhost:5173
- Django admin: http://localhost:8000/admin/
- To'xtatish: `Ctrl+C`.
- Port band bo'lsa: `$env:BACKEND_PORT='8011'; $env:FRONTEND_PORT='5181'`.

Faqat frontendni alohida ochishda `frontend/.env.example` ni
`frontend/.env.local` ga nusxalang va `npm run dev` buyrug'ini bajaring.
`.env.example` namunadir; ishlab chiqarish kalitlari bilan to'ldirilmaydi va commit qilinmaydi.

## Sun'iy demo hisoblari

`seed_intellect_demo` faqat `DEBUG=True` va `DEMO_MODE=True` muhitida ishlaydi.
Quyidagi hisoblar va ularning ma'lumotlari mahalliy kompyuterda yaratiladi.

| Rol | Login | Faqat demo uchun parol |
| --- | --- | --- |
| Administrator | `int-admin` | `IntellektDemo123!` |
| O'qituvchi | `int-teacher-1` | `IntellektDemo123!` |
| Rahbar | `int-leader` | `IntellektDemo123!` |
| Kursant | `int-student-01` | `IntellektDemo123!` |

Demo uchun 24 ta kursant, sun'iy video, material, topshiriq va natijalar yaratiladi.
Haqiqiy foydalanuvchi bazasi yoki yuz tasvirlari tarqatilmaydi. FaceID'ni
sinash uchun tekshiruvchi o'z lokal profiliga ruxsatli namuna rasmini kiritadi.
Bu rasm va keyinchalik yaratilgan ma'lumotlar Git tomonidan e'tiborsiz qoldiriladi.

## Tekshirish

Backend papkasida:

```powershell
.venv/Scripts/python.exe manage.py check
.venv/Scripts/python.exe manage.py test main_video.test_hemis_import_security main_video.test_exam_face_access main_video.test_learning_features main_video.test_student_lookup intellect.tests.test_profile_deliveries intellect.tests.test_features intellect.tests.test_proctoring_review intellect.tests.test_access live_quiz.tests --noinput
```

Frontend papkasida:

```powershell
node --test tests/*.test.mjs
npm run build
```

Aniq natijalar va test doirasi [VALIDATION.md](docs/VALIDATION.md) da yozilgan.
Portretga bog'liq ikki model testi ushbu tarqatishda fixture yo'qligi sabab skip bo'ladi;
kirish ruxsatlari va 70% chegarasi bo'yicha API testlari ishlaydi.

## GitHub taqdimot tartibi

Hakamlar repositoryga **Read** roli bilan taklif qilinadi; ular kodni
ko'rishi va klonlashi mumkin, push yoki sozlamalarni o'zgartirish huquqi berilmaydi.
GitHub'dagi huquq bilan lokal demo ilovasidagi rol alohida boshqariladi.
Taklif va kirishni yopish tartibi: [REVIEW_ACCESS.md](docs/REVIEW_ACCESS.md).

## Ushbu nusxaga kiritilmagan ma'lumotlar

Oldingi Git tarixi, `.env` fayllari, ishchi bazalar/SQL backup,
operatsion kalit va parollar, haqiqiy media, yuz namunalari va proktor kadrlari
kiritilmagan. Lokal demo kalitlari birinchi ishga tushishda yaratiladi va Git'ga qo'shilmaydi.
Asl tizimda ishlatilgan eski kalit va parollarni yangilash alohida operatsion vazifadir.
