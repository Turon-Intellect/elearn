from django.db.models import Q
from main_video.models import CategoryQuiz, Course, Group, Users
from .models import CourseAudience, StaffScope


def is_admin(user):
    return bool(getattr(user, "is_authenticated", False) and (user.role == "admin" or user.is_superuser))


def visible_courses(user):
    queryset = Course.objects.all()
    if not getattr(user, "is_authenticated", False):
        return queryset.none()
    if is_admin(user):
        return queryset
    if user.role == "teacher":
        return queryset.filter(teacher=user).distinct()
    if user.role == "leader":
        return queryset.filter(audience__groups__scoped_staff__user=user).distinct()
    if user.role == "student":
        query = Q(audience__students=user)
        if user.group_id:
            query |= Q(audience__groups=user.group_id)
        return queryset.filter(query).distinct()
    return queryset.none()


def can_view_course(user, course):
    return visible_courses(user).filter(pk=getattr(course, "pk", course)).exists()


def can_manage_course(user, course):
    return is_admin(user) or (getattr(user, "role", None) == "teacher" and course.teacher.filter(pk=user.pk).exists())


def visible_students(user):
    queryset = Users.objects.filter(role="student")
    if is_admin(user):
        return queryset
    if user.role == "student":
        return queryset.filter(pk=user.pk)
    if user.role == "leader":
        return queryset.filter(group__scoped_staff__user=user).distinct()
    if user.role == "teacher":
        audiences = CourseAudience.objects.filter(course__teacher=user)
        result = queryset.filter(Q(group_id__in=audiences.values_list("groups__id", flat=True)) |
                                 Q(pk__in=audiences.values_list("students__id", flat=True)))
        scope = StaffScope.objects.filter(user=user).first()
        if scope and scope.groups.exists():
            result = result.filter(group__in=scope.groups.all())
        return result.distinct()
    return queryset.none()


def visible_groups(user):
    if is_admin(user):
        return Group.objects.all()
    if user.role == "leader":
        return Group.objects.filter(scoped_staff__user=user)
    if user.role == "teacher":
        return Group.objects.filter(id__in=visible_students(user).values("group_id")).distinct()
    return Group.objects.filter(pk=user.group_id) if user.role == "student" else Group.objects.none()


def course_students(course):
    audience = CourseAudience.objects.filter(course=course).first()
    if not audience:
        return Users.objects.none()
    return Users.objects.filter(role="student").filter(Q(group__in=audience.groups.all()) | Q(pk__in=audience.students.all())).distinct()


def target_matches(user, target):
    if not target.groups.exists() and not target.students.exists():
        return True
    return target.students.filter(pk=user.pk).exists() or bool(user.group_id and target.groups.filter(pk=user.group_id).exists())


def visible_category_quizzes(user):
    queryset = CategoryQuiz.objects.all()
    if is_admin(user):
        return queryset
    if user.role == "teacher":
        return queryset.filter(teacher=user)
    if user.role != "student":
        return queryset.none()
    grant = Q(category_grants__user=user, category_grants__is_enabled=True)
    if user.group_id:
        grant |= Q(category_grants__group_id=user.group_id, category_grants__is_enabled=True)
    return queryset.filter(Q(category_id__in=visible_courses(user).values("category_id")) | grant).distinct()
