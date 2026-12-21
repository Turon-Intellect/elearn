import {
  buildCategoryGroupDetail,
  buildSectionGroupDetail,
  buildStudentCategoryGroupDetail,
  buildStudentSectionGroupDetail,
  ResultsOverviewCard,
} from "./resultsHistoryCards.jsx";
import { EmptyState } from "./resultsHistoryShared.jsx";

export const ManagerSectionResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Bo'lim natijalari topilmadi"
        description="Tanlangan filtrlar bilan ko'lam ichida bo'lim testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {groups.map((courseGroup) => {
        const detail = buildSectionGroupDetail(courseGroup);

        return (
          <ResultsOverviewCard
            key={`${courseGroup.course.id || courseGroup.course.title}-${courseGroup.category.id || courseGroup.category.title}`}
            detail={detail}
            onOpen={onOpenDetail}
          />
        );
      })}
    </div>
  );
};

export const ManagerCategoryResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Umumiy test natijalari topilmadi"
        description="Tanlangan filtrlar bilan ko'lam ichida umumiy testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {groups.map((categoryGroup, groupIndex) => {
        const detail = buildCategoryGroupDetail(categoryGroup);

        return (
          <ResultsOverviewCard
            key={`${categoryGroup.category.id || categoryGroup.category.title}-${groupIndex}`}
            detail={detail}
            onOpen={onOpenDetail}
          />
        );
      })}
    </div>
  );
};

export const StudentSectionResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Bo'lim natijalari topilmadi"
        description="Tanlangan filtrlar bilan talabaga tegishli bo'lim testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {groups.map((courseGroup) => {
        const detail = buildStudentSectionGroupDetail(courseGroup);

        return (
          <ResultsOverviewCard
            key={`${courseGroup.course.id || courseGroup.course.title}-${courseGroup.category.id || courseGroup.category.title}`}
            detail={detail}
            onOpen={onOpenDetail}
          />
        );
      })}
    </div>
  );
};

export const StudentCategoryResultsBlock = ({ groups, onOpenDetail }) => {
  if (groups.length === 0) {
    return (
      <EmptyState
        title="Kategoriya natijalari topilmadi"
        description="Tanlangan filtrlar bilan talabaga tegishli kategoriya testi urinishlari hozircha yo'q."
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {groups.map((categoryGroup, groupIndex) => {
        const detail = buildStudentCategoryGroupDetail(categoryGroup);

        return (
          <ResultsOverviewCard
            key={`${categoryGroup.category.id || categoryGroup.category.title}-${groupIndex}`}
            detail={detail}
            onOpen={onOpenDetail}
          />
        );
      })}
    </div>
  );
};
