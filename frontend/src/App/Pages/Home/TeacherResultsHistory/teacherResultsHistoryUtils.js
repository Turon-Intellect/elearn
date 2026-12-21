import { safeArray } from "../ResultsHistory/resultsHistoryUtils.js";
export const buildFilterCatalog = (data) => {
  const courseMap = new Map();
  const sectionMap = new Map();
  const categoryMap = new Map();
  const quizMap = new Map();
  const groupMap = new Map();
  const studentMap = new Map();

  safeArray(data?.sectionResults).forEach((courseGroup) => {
    if (courseGroup.course.id) {
      courseMap.set(String(courseGroup.course.id), {
        id: String(courseGroup.course.id),
        title: courseGroup.course.title,
      });
    }

    if (courseGroup.category.id) {
      categoryMap.set(String(courseGroup.category.id), {
        id: String(courseGroup.category.id),
        title: courseGroup.category.title,
      });
    }

    safeArray(courseGroup.sections).forEach((sectionGroup) => {
      if (sectionGroup.section.id) {
        sectionMap.set(String(sectionGroup.section.id), {
          id: String(sectionGroup.section.id),
          title: sectionGroup.section.title,
          order: sectionGroup.section.order,
          courseId: courseGroup.course.id ? String(courseGroup.course.id) : "",
          categoryId: courseGroup.category.id ? String(courseGroup.category.id) : "",
          courseTitle: courseGroup.course.title,
        });
      }

      if (sectionGroup.quiz.id) {
        quizMap.set(`section:${sectionGroup.quiz.id}`, {
          key: `section:${sectionGroup.quiz.id}`,
          id: String(sectionGroup.quiz.id),
          source: "section",
          label: `${sectionGroup.section.title} testi`,
          courseId: courseGroup.course.id ? String(courseGroup.course.id) : "",
          sectionId: sectionGroup.section.id ? String(sectionGroup.section.id) : "",
          categoryId: courseGroup.category.id ? String(courseGroup.category.id) : "",
        });
      }

      safeArray(sectionGroup.students).forEach((studentEntry) => {
        if (studentEntry.student.group.id) {
          groupMap.set(String(studentEntry.student.group.id), {
            id: String(studentEntry.student.group.id),
            name: studentEntry.student.group.name,
          });
        }

        if (studentEntry.student.id) {
          studentMap.set(String(studentEntry.student.id), {
            id: String(studentEntry.student.id),
            fullName: studentEntry.student.fullName,
            hemisId: studentEntry.student.hemisId,
            groupId: studentEntry.student.group.id ? String(studentEntry.student.group.id) : "",
            groupName: studentEntry.student.group.name,
          });
        }
      });
    });
  });

  safeArray(data?.categoryResults).forEach((categoryGroup) => {
    if (categoryGroup.category.id) {
      categoryMap.set(String(categoryGroup.category.id), {
        id: String(categoryGroup.category.id),
        title: categoryGroup.category.title,
      });
    }

    safeArray(categoryGroup.quizzes).forEach((quizGroup) => {
      if (quizGroup.quiz.id) {
        quizMap.set(`category:${quizGroup.quiz.id}`, {
          key: `category:${quizGroup.quiz.id}`,
          id: String(quizGroup.quiz.id),
          source: "category",
          label: quizGroup.quiz.title,
          courseId: "",
          sectionId: "",
          categoryId: categoryGroup.category.id ? String(categoryGroup.category.id) : "",
        });
      }

      safeArray(quizGroup.students).forEach((studentEntry) => {
        if (studentEntry.student.group.id) {
          groupMap.set(String(studentEntry.student.group.id), {
            id: String(studentEntry.student.group.id),
            name: studentEntry.student.group.name,
          });
        }

        if (studentEntry.student.id) {
          studentMap.set(String(studentEntry.student.id), {
            id: String(studentEntry.student.id),
            fullName: studentEntry.student.fullName,
            hemisId: studentEntry.student.hemisId,
            groupId: studentEntry.student.group.id ? String(studentEntry.student.group.id) : "",
            groupName: studentEntry.student.group.name,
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

