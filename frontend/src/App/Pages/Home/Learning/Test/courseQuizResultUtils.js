export const clampPercent = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, Math.round(numericValue)));
};

export const formatCount = (value) =>
  new Intl.NumberFormat("uz-UZ").format(Math.max(0, Number(value) || 0));

export const getPerformanceBand = (scorePercent) => {
  if (scorePercent >= 90) {
    return {
      label: "A'lo",
      hint: "Mavzu juda yaxshi o'zlashtirilgan.",
    };
  }

  if (scorePercent >= 75) {
    return {
      label: "Yaxshi",
      hint: "Natija barqaror va ishonchli.",
    };
  }

  if (scorePercent >= 60) {
    return {
      label: "Barqaror",
      hint: "Asosiy qismi tushunilgan, lekin kuchaytirish joylari bor.",
    };
  }

  if (scorePercent >= 40) {
    return {
      label: "Rivojlanmoqda",
      hint: "Natijani yana oshirish uchun qayta ko'rib chiqish foydali bo'ladi.",
    };
  }

  return {
    label: "Boshlang'ich",
    hint: "Asosiy savollarni yana bir bor mustahkamlash kerak.",
  };
};

export const buildNarrative = ({
  correctAnswers,
  incorrectAnswers,
  isPassed,
  requiredPercent,
  scorePercent,
  totalQuestions,
}) => {
  const missingPercent =
    requiredPercent != null ? Math.max(requiredPercent - scorePercent, 0) : null;
  const leadPercent =
    requiredPercent != null ? Math.max(scorePercent - requiredPercent, 0) : null;
  const requiredCorrectAnswers =
    requiredPercent != null && totalQuestions > 0
      ? Math.ceil((requiredPercent / 100) * totalQuestions)
      : null;
  const missingAnswers =
    requiredCorrectAnswers != null
      ? Math.max(requiredCorrectAnswers - correctAnswers, 0)
      : null;

  if (isPassed) {
    return {
      title:
        requiredPercent != null
          ? `Talabdan ${leadPercent}% yuqori natija`
          : "Test muvaffaqiyatli yakunlandi",
      description:
        totalQuestions > 0
          ? `${formatCount(totalQuestions)} ta savoldan ${formatCount(
              correctAnswers,
            )} tasiga to'g'ri javob berdingiz. ${formatCount(
              incorrectAnswers,
            )} ta savol esa keyingi urinishlarda yanada mustahkamlanishi mumkin.`
          : "Natija muvaffaqiyatli saqlandi.",
      note:
        requiredPercent != null
          ? `O'tish chegarasi ${requiredPercent}% edi.`
          : "Bu test uchun o'tish chegarasi ko'rsatilmagan.",
    };
  }

  return {
    title:
      missingPercent != null
        ? `O'tish uchun yana ${missingPercent}% kerak`
        : "Natijani yaxshilash mumkin",
    description:
      totalQuestions > 0
        ? `${formatCount(correctAnswers)} ta to'g'ri javob berildi, ${formatCount(
            incorrectAnswers,
          )} ta savol ustida esa qayta ishlash kerak.`
        : "Yana bir urinish bilan natijani yaxshilash mumkin.",
    note:
      missingAnswers != null && missingAnswers > 0
        ? `Bu taxminan yana ${formatCount(
            missingAnswers,
          )} ta to'g'ri javob degani.`
        : requiredPercent != null
          ? `O'tish chegarasi ${requiredPercent}% edi.`
          : "O'tish chegarasi ko'rsatilmagan.",
  };
};
