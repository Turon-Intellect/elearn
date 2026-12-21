# Taqdimot nusxasini tekshirish

Ushbu repository yangi, eski Git tarixisiz tayyorlangan nusxadir.
Asl backend va frontend papkalari ko'chirilmagan yoki qayta nomlanmagan.

## Sanitizatsiya

- Faqat ilova kodi, testlar, ochiq brend resurslari va hujjatlar ko'chirildi.
- Ishchi `.env`, SQL/database, backup, media va biometrik/proktor fayllari chiqarib tashlandi.
- Base sozlamalardagi doimiy Django kaliti lokal kalit generatsiyasiga almashtirildi.
- PostgreSQL login/paroli va host qiymatlari muhit o'zgaruvchilariga ko'chirildi.
- HEMIS importidagi eski login/parol olib tashlandi: `HEMIS_API_BASE_URL`,
  `HEMIS_API_LOGIN`, `HEMIS_API_PASSWORD` talab qilinadi. Import tashqi
  integratsiyalar yoqilgandagina ishlaydi, HTTPS talab qiladi, login redirectini
  kuzatmaydi va login xatolarida hisob ma'lumotlarini logga chiqarmaydi.
- Ichki IPv4 manzillari hujjat namunalari uchun ajratilgan manzil bilan almashtirildi.
- FaceID model vaznlari Git'ga qo'shilmaydi; ularni tayyorlash buyrug'i va litsenziyalar saqlandi.
- Ichki `backend/storage` ham to'liq ignore qilinadi; faqat bo'sh `.gitkeep` fayliga ruxsat berilgan.
- Runtime media qoidasi faqat backend/root media papkalariga bog'langan;
  frontenddagi `Media` komponenti ham Git manifestiga kirishi tekshirildi.
- GitHub Actions tashqi amallari tekshirilgan commit SHA qiymatlariga mahkamlandi; workflow huquqi `contents: read` bilan cheklangan.
- Portret fixture tarqatilmaydi; ikki haqiqiy rasmga bog'liq test buning uchun ochiq skip qiladi.

Avtomatik skaner yo'l va xato turini chiqaradi, maxfiy qiymatlarni logga yozmaydi.
U aniqlangan kalit formatlari va ichki manzillarni tekshiradi; bu qo'lda ko'rib
chiqishning barcha holatlarini qamrab oladigan sertifikat emas.

## Test doirasi

FaceID kirish/retake/resume, profilga yuborilgan material va vazifalar,
JWT/rol, proktor tekshiruvi va jonli test oqimi bo'yicha tanlangan regressiya
to'plami ishlatiladi.

2026-12-21 kuni aynan tarqatiladigan nusxada bajarilgan tekshiruvlar:

- `manage.py check`: 0 ta muammo.
- Sun'iy muhit qiymatlari bilan `check --deploy --settings=core.settings_production`:
  xato yo'q; ixtiyoriy HSTS preload uchun `security.W021` ogohlantirishi bor.
  Tekshiruv haqiqiy bazaga yoki tashqi xizmatga ulanmadi.
- Asosiy backend regressiya to'plami: 121 ta test,
  119 tasi o'tdi, portret fixture talab qiladigan 2 tasi skip qilindi.
- Qo'shimcha HEMIS xavfsizlik regressiyasi: 6 ta test o'tdi. Ular demo/mavjud
  bo'lmagan konfiguratsiyada tarmoq chaqirilmasligi, HTTP rad etilishi, login
  redirecti o'chirilishi va xatolarda parol chiqmasligini tekshiradi.
- `node --test tests/*.test.mjs`: 30 ta test o'tdi, xato va skip yo'q.
- `npm run build`: muvaffaqiyatli. 500 kB dan katta ayrim bundle bo'laklari
  uchun Vite tavsiyasi mavjud; bu build xatosi emas.
- 3 ta PDF hujjatning jami 4 sahifasi ochildi, render qilindi va ko'rib chiqildi.
- Yuklash manifesti maxfiy fayl yo'llari, ma'lum token/kalit formatlari,
  ichki manzillar va asl lokal konfiguratsiyadagi maxfiy qiymatlar bilan tekshirildi:
  403 ta Git faylida bloklovchi topilma yo'q. Ikki `example.org` credential URL'i
  xavfli havolalarni rad etishni tekshiradigan sun'iy test fixturelari sifatida ko'rib chiqildi.

Toza Linux muhitidagi birinchi CI ishga tushishi Word hisobot moduli uchun
yetishmayotgan `python-docx` bog'liqligini aniqladi. Ishlaydigan lokal muhitdagi
`python-docx==1.2.0`, bevosita import qilinadigan `lxml==6.1.3` va testdagi
`cbor2==6.3.0` talablar ro'yxatiga qo'shildi. Frontendning `Media` komponenti
ignore qoidasi ostida qolmasligi ham tuzatildi.

Eski `main_video.tests.SectionOneApiTests` fixturelari kurs auditoriyasiga
biriktirishni yaratmagani uchun keng legacy to'plamda 404 holatlari mavjud.
Bu taqdimot ularni yashirib barcha eski testlar o'tdi deb da'vo qilmaydi.

Brauzer/kamera bilan amaliy tekshiruv ushbu muhitda Windows sandbox ruxsat
xatosi sabab bajarilmadi. Ko'rinish skrinshotlari haqiqiy tekshiruvsiz yaratilmagan.
