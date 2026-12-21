# Results History

How to test:

1. Student, teacher va admin userlar bilan alohida login qiling.
2. Header ichida `Test Natijalari` tugmasi ko'rinishini tekshiring.
3. `/results-history` route ochilib, rolega qarab quyidagi GET request ketayotganini tekshiring:
   - student: `/api/results-history/student/?source=all`
   - teacher: `/api/results-history/teacher/?source=all`
   - admin: `/api/results-history/admin/?source=all`
4. `Barcha`, `Section Testlar`, `Category Testlar` tablarini bosib `source` query almashayotganini tekshiring.
5. Student scope'da section/category bloklari ichida `attempts[]` render bo'lishini tekshiring.
6. Teacher va admin scope'da har bir student qatordagi `Batafsil` tugmasi drawer ochishini tekshiring.
7. Filterlarni almashtirib request query string yangilanayotganini va `Reset Filters` ishlashini tekshiring.
