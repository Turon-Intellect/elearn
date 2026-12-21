export const TAB_ITEMS = [
  {
    value: "all",
    label: "Barcha",
    helper: "Bo'lim va kategoriya test oqimlari",
  },
  {
    value: "section",
    label: "Bo'lim testlari",
    helper: "Kurs ichidagi bo'lim testlari",
  },
  {
    value: "category",
    label: "Kategoriya testlari",
    helper: "Kategoriya bo'yicha umumiy testlar",
  },
];

export const SCOPE_META = {
  student: {
    badge: "Talaba tahlil oqimi",
    title: "Mening test natijalarim",
    description:
      "O'zingiz ishlagan bo'lim va kategoriya test urinishlarini bitta sahifada ko'ring va har bir test bo'yicha urinishlaringizni tahlil qiling.",
    endpoint: "/api/results-history/student/",
    emptyDescription:
      "Talaba ko'lamida urinishlar topilmadi yoki filtrlar juda torayib ketgan.",
    errorTitle: "Talaba test natijalari yuklanmadi",
    visibleLabel: "Jami yechilgan testlar",
  },
  teacher: {
    badge: "O'qituvchi tahlil oqimi",
    title: "O'qituvchi test natijalari",
    description:
      "O'qituvchiga tegishli bo'lim va kategoriya test urinishlarini bitta sahifada ko'ring, filtrlang va har bir talaba urinishini tahlil qiling.",
    endpoint: "/api/results-history/teacher/",
    emptyDescription:
      "O'qituvchi ko'lamida urinishlar topilmadi yoki filtrlar juda torayib ketgan.",
    errorTitle: "O'qituvchi test natijalari yuklanmadi",
    visibleLabel: "Jami bo'limlar",
  },
  admin: {
    badge: "Admin tahlil oqimi",
    title: "Admin test natijalari",
    description:
      "Platformadagi bo'lim va kategoriya test natijalarini bitta sahifada ko'ring va talabalar urinishlarini ko'lam bo'yicha tahlil qiling.",
    endpoint: "/api/results-history/admin/",
    emptyDescription:
      "Admin ko'lamida urinishlar topilmadi yoki filtrlar juda torayib ketgan.",
    errorTitle: "Admin test natijalari yuklanmadi",
    visibleLabel: "Jami bo'limlar",
  },
};

export const SUMMARY_TONES = {
  blue: {
    shell: "border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-blue-500 text-white",
  },
  emerald: {
    shell: "border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-emerald-500 text-white",
  },
  amber: {
    shell: "border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-amber-500 text-white",
  },
  violet: {
    shell: "border-[#e5e7eb] bg-white dark:border-slate-800 dark:bg-slate-900",
    icon: "bg-violet-500 text-white",
  },
};

export const EMPTY_ARRAY = [];

export const safeArray = (value) => (Array.isArray(value) ? value : EMPTY_ARRAY);

export const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatNumber = (value) => new Intl.NumberFormat("uz-UZ").format(toNumber(value));

export const formatPercent = (value) => {
  const safeValue = toNumber(value);
  return `${safeValue.toFixed(Number.isInteger(safeValue) ? 0 : 1).replace(/\.0$/, "")}%`;
};

export const formatDateTime = (value) => {
  if (!value) return "Hali urinish yo'q";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sana noto'g'ri";

  return new Intl.DateTimeFormat("uz-UZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const countActiveFilters = (filters) => {
  return Object.entries(filters).reduce((total, [key, value]) => {
    if (key === "source" || value === "" || value === undefined || value === null) return total;
    return total + 1;
  }, 0);
};

export const buildTeacherNames = (teachers) => {
  const labels = safeArray(teachers)
    .map((teacher) => teacher.fullName || [teacher.firstName, teacher.lastName].filter(Boolean).join(" ").trim())
    .filter(Boolean);

  if (labels.length === 0) return "O'qituvchi biriktirilmagan";
  return labels.join(", ");
};

export const getAttemptSortValue = (attempt) => {
  return (
    Date.parse(attempt?.finishedAt || "") ||
    Date.parse(attempt?.createdAt || "") ||
    Date.parse(attempt?.startedAt || "") ||
    0
  );
};

export const buildManagerFilterCatalog = (data) => {
  const courseMap = new Map();
  const sectionMap = new Map();
  const categoryMap = new Map();
  const quizMap = new Map();
  const groupMap = new Map();
  const studentMap = new Map();

  safeArray(data?.sectionResults).forEach((courseGroup) => {
    const course = courseGroup?.course ?? {};
    const category = courseGroup?.category ?? {};

    if (course.id) {
      courseMap.set(String(course.id), {
        id: String(course.id),
        title: course.title ?? "",
      });
    }

    if (category.id) {
      categoryMap.set(String(category.id), {
        id: String(category.id),
        title: category.title ?? "",
      });
    }

    safeArray(courseGroup?.sections).forEach((sectionGroup) => {
      const section = sectionGroup?.section ?? {};
      const quiz = sectionGroup?.quiz ?? {};

      if (section.id) {
        sectionMap.set(String(section.id), {
          id: String(section.id),
          title: section.title ?? "",
          order: section.order,
          courseId: course.id ? String(course.id) : "",
          categoryId: category.id ? String(category.id) : "",
          courseTitle: course.title ?? "",
        });
      }

      if (quiz.id) {
        quizMap.set(`section:${quiz.id}`, {
          key: `section:${quiz.id}`,
          id: String(quiz.id),
          source: "section",
          label: `${section.title ?? "Bo'lim"} testi`,
          courseId: course.id ? String(course.id) : "",
          sectionId: section.id ? String(section.id) : "",
          categoryId: category.id ? String(category.id) : "",
        });
      }

      safeArray(sectionGroup?.students).forEach((studentEntry) => {
        const student = studentEntry?.student ?? {};
        const group = student.group ?? {};

        if (group.id) {
          groupMap.set(String(group.id), {
            id: String(group.id),
            name: group.name ?? "",
          });
        }

        if (student.id) {
          studentMap.set(String(student.id), {
            id: String(student.id),
            fullName: student.fullName ?? "",
            hemisId: student.hemisId ?? "",
            groupId: group.id ? String(group.id) : "",
            groupName: group.name ?? "",
          });
        }
      });
    });
  });

  safeArray(data?.categoryResults).forEach((categoryGroup) => {
    const category = categoryGroup?.category ?? {};

    if (category.id) {
      categoryMap.set(String(category.id), {
        id: String(category.id),
        title: category.title ?? "",
      });
    }

    safeArray(categoryGroup?.quizzes).forEach((quizGroup) => {
      const quiz = quizGroup?.quiz ?? {};

      if (quiz.id) {
        quizMap.set(`category:${quiz.id}`, {
          key: `category:${quiz.id}`,
          id: String(quiz.id),
          source: "category",
          label: quiz.title ?? "Test",
          courseId: "",
          sectionId: "",
          categoryId: category.id ? String(category.id) : "",
        });
      }

      safeArray(quizGroup?.students).forEach((studentEntry) => {
        const student = studentEntry?.student ?? {};
        const group = student.group ?? {};

        if (group.id) {
          groupMap.set(String(group.id), {
            id: String(group.id),
            name: group.name ?? "",
          });
        }

        if (student.id) {
          studentMap.set(String(student.id), {
            id: String(student.id),
            fullName: student.fullName ?? "",
            hemisId: student.hemisId ?? "",
            groupId: group.id ? String(group.id) : "",
            groupName: group.name ?? "",
          });
        }
      });
    });
  });

  const sortByTitle = (left, right) => left.title.localeCompare(right.title, "uz");
  const sortByLabel = (left, right) => left.label.localeCompare(right.label, "uz");
  const sortByName = (left, right) => left.name.localeCompare(right.name, "uz");
  const sortByFullName = (left, right) => left.fullName.localeCompare(right.fullName, "uz");

  return {
    courses: [...courseMap.values()].sort(sortByTitle),
    sections: [...sectionMap.values()].sort((left, right) => {
      const leftOrder = left.order === null || left.order === undefined ? 9999 : left.order;
      const rightOrder = right.order === null || right.order === undefined ? 9999 : right.order;
      if (left.courseId !== right.courseId) return left.courseTitle.localeCompare(right.courseTitle, "uz");
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
      return left.title.localeCompare(right.title, "uz");
    }),
    categories: [...categoryMap.values()].sort(sortByTitle),
    quizzes: [...quizMap.values()].sort(sortByLabel),
    groups: [...groupMap.values()].sort(sortByName),
    students: [...studentMap.values()].sort(sortByFullName),
  };
};

export const buildStudentFilterCatalog = (data) => {
  const courseMap = new Map();
  const sectionMap = new Map();
  const categoryMap = new Map();
  const quizMap = new Map();

  safeArray(data?.sectionResults).forEach((courseGroup) => {
    const course = courseGroup?.course ?? {};
    const category = courseGroup?.category ?? {};

    if (course.id) {
      courseMap.set(String(course.id), {
        id: String(course.id),
        title: course.title ?? "",
      });
    }

    if (category.id) {
      categoryMap.set(String(category.id), {
        id: String(category.id),
        title: category.title ?? "",
      });
    }

    safeArray(courseGroup?.sections).forEach((sectionGroup) => {
      const section = sectionGroup?.section ?? {};
      const quiz = sectionGroup?.quiz ?? {};

      if (section.id) {
        sectionMap.set(String(section.id), {
          id: String(section.id),
          title: section.title ?? "",
          order: section.order,
          courseId: course.id ? String(course.id) : "",
          categoryId: category.id ? String(category.id) : "",
          courseTitle: course.title ?? "",
        });
      }

      if (quiz.id) {
        quizMap.set(`section:${quiz.id}`, {
          key: `section:${quiz.id}`,
          id: String(quiz.id),
          source: "section",
          label: `${section.title ?? "Bo'lim"} testi`,
          courseId: course.id ? String(course.id) : "",
          sectionId: section.id ? String(section.id) : "",
          categoryId: category.id ? String(category.id) : "",
        });
      }
    });
  });

  safeArray(data?.categoryResults).forEach((categoryGroup) => {
    const category = categoryGroup?.category ?? {};

    if (category.id) {
      categoryMap.set(String(category.id), {
        id: String(category.id),
        title: category.title ?? "",
      });
    }

    safeArray(categoryGroup?.quizzes).forEach((quizGroup) => {
      const quiz = quizGroup?.quiz ?? {};

      if (quiz.id) {
        quizMap.set(`category:${quiz.id}`, {
          key: `category:${quiz.id}`,
          id: String(quiz.id),
          source: "category",
          label: quiz.title ?? "Test",
          courseId: "",
          sectionId: "",
          categoryId: category.id ? String(category.id) : "",
        });
      }
    });
  });

  const sortByTitle = (left, right) => left.title.localeCompare(right.title, "uz");
  const sortByLabel = (left, right) => left.label.localeCompare(right.label, "uz");

  return {
    courses: [...courseMap.values()].sort(sortByTitle),
    sections: [...sectionMap.values()].sort((left, right) => {
      const leftOrder = left.order === null || left.order === undefined ? 9999 : left.order;
      const rightOrder = right.order === null || right.order === undefined ? 9999 : right.order;
      if (left.courseId !== right.courseId) return left.courseTitle.localeCompare(right.courseTitle, "uz");
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
      return left.title.localeCompare(right.title, "uz");
    }),
    categories: [...categoryMap.values()].sort(sortByTitle),
    quizzes: [...quizMap.values()].sort(sortByLabel),
    groups: [],
    students: [],
  };
};

