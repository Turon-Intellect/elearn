# Hakamlar uchun Private + Read

Manzil: https://github.com/Turon-Intellect/elearn

Repository tashkilotga tegishli va Private holatda saqlanadi.
Hakamga repository darajasida **Read** huquqi beriladi; uni tashkilot
administratori yoki yozish huquqli jamoaga qo'shish shart emas.

1. `Settings -> Collaborators and teams / Manage access -> Add people`.
2. Tasdiqlangan GitHub username ni tanlang va `Read` rolini bering.
3. Taklif qabul qilingach, samarali rol ham `Read` ekanini tekshiring.
   Organization yoki team orqali meros bo'lib kelgan kuchliroq huquq
   mavjud bo'lsa, oddiy Read taklifi uni pasaytirmaydi.
4. Taqdimot tugagach, shu sahifada hakamning to'g'ridan-to'g'ri
   repository huquqini yoki hali qabul qilinmagan taklifini olib tashlang.

GitHub REST API'da Read uchun `permission: pull` qiymati ishlatiladi.
Hakamlarning username yoki email ro'yxati repositoryga yozilmaydi.
Taklif yuborish uchun ularning manzillari loyiha egasi tomonidan berilishi kerak.

Read kodni ko'rish/klonlash huquqini beradi; saqlab olingan nusxani keyin
masofadan o'chirish imkoni yo'q. Read foydalanuvchisi issue yoki izoh kabi
hamkorlik funksiyalaridan ham foydalanishi mumkin.

Manbalar:

- [Organization repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
- [Collaborators REST API](https://docs.github.com/en/rest/collaborators/collaborators#add-a-repository-collaborator)
- [Removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
