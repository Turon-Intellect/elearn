from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .planning import NotificationViewSet, OwnPlanViewSet, OwnTaskViewSet
from .materials import AudienceViewSet, MaterialViewSet
from . import authentication as auth
from . import analysis
from .cases import CaseViewSet, SubmissionViewSet
from .assignments import AssignmentViewSet, WorkViewSet
from .exams import ExamViewSet, ProctorViewSet
from .local_library import local_library
from .proctor_reviews import ProctorSessionViewSet, AuditViewSet, evidence_file

app_name = "intellect"
router = DefaultRouter()
router.register("proctor-sessions", ProctorSessionViewSet, basename="proctor-session")
router.register("audit", AuditViewSet, basename="audit")
router.register("exams", ExamViewSet, basename="exam")
router.register("proctor-events", ProctorViewSet, basename="proctor-event")
router.register("cases", CaseViewSet, basename="case")
router.register("case-submissions", SubmissionViewSet, basename="case-submission")
router.register("assignments", AssignmentViewSet, basename="assignment")
router.register("work", WorkViewSet, basename="work")
router.register("materials", MaterialViewSet, basename="material")
router.register("audiences", AudienceViewSet, basename="audience")
router.register("plans", OwnPlanViewSet, basename="plan")
router.register("tasks", OwnTaskViewSet, basename="task")
router.register("notifications", NotificationViewSet, basename="notification")
urlpatterns = [path("", include(router.urls)),
    path("proctor-evidence/<uuid:evidence_id>/", evidence_file, name="proctor-evidence"),
    path("local-library/", local_library),
    path("catalog/", analysis.catalog), path("analysis/", analysis.analysis_view), path("monitoring/", analysis.monitoring),
    path("security/", auth.security_status), path("auth/register/options/", auth.register_options),
    path("auth/complete/", auth.complete_ceremony), path("device-resets/", auth.device_resets),
    path("device-resets/<int:pk>/review/", auth.review_device_reset),
]
