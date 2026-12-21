from importlib import import_module

from django.urls import path, include
from rest_framework.routers import DefaultRouter

from main_video.certificate_public_views import certificate_public_file_view, certificate_public_view
from main_video.report_views import GroupCertificateWordAPIView
from main_video.student_lookup import PublicStudentListAPIView, PublicStudentVerificationAPIView
from main_video.views import (
    MyTokenObtainPairView,
    UserViewSet,
    GroupViewSet,
    CategoryViewSet,
    CourseViewSet,
    CourseProgressViewSet,
    SectionViewSet,
    SectionProgressViewSet,
    MissiyaViewSet,
    VazifaBajarishViewSet,
    VideoViewSet,
    VideoRatingViewSet,
    CommentViewSet, CategoryMainViewSet, CourseMainViewSet, UserOneViewSet, SectionOneViewSet,
    AdminVazifaApproveViewSet, SectionVazifasViewSet, QuizViewSet, QuizResultViewSet, CertificateViewSet,
    CertificateTypeViewSet,
    UserPlatformCredentialViewSet,
    CategoryQuizViewSet,
    CategoryQuizQuestionViewSet,
    CategoryQuizGrantViewSet,
    VideoProgresViews,
    FaceVerificationAPIView,
    StudentListAPIView, ElonsListAPIView,
    VideoStreamPlayerProxyAPIView,
    video_stream_player_page,
)


def _optional_attr(module_name, attr_name):
    try:
        module = import_module(module_name)
    except ModuleNotFoundError as exc:
        missing_name = exc.name or ""
        if missing_name == module_name or missing_name.startswith("main_video."):
            return None
        raise
    return getattr(module, attr_name, None)


ChatViewSet = _optional_attr("main_video.chat_views", "ChatViewSet")
DashboardViewSet = _optional_attr("main_video.dashboard_views", "DashboardViewSet")
MonitoringViewSet = _optional_attr("main_video.monitoring_views", "MonitoringViewSet")
ResultsHistoryViewSet = _optional_attr("main_video.results_history_views", "ResultsHistoryViewSet")
StudentHemisIdRecoveryAPIView = _optional_attr("main_video.account_recovery_views", "StudentHemisIdRecoveryAPIView")
StudentVerificationAPIView = _optional_attr("main_video.account_recovery_views", "StudentVerificationAPIView")
StudentPasswordResetAPIView = _optional_attr("main_video.account_recovery_views", "StudentPasswordResetAPIView")

router = DefaultRouter()
from main_video.lesson_resources import LessonResourceViewSet
from main_video.face_id_views import FaceEnrollmentAPIView
from main_video.material_files import material_file, material_preview
router.register(r"lesson-resources", LessonResourceViewSet, basename="lesson-resource")

router.register(r'users', UserViewSet)
router.register(r'groups', GroupViewSet, basename='groups')
router.register(r'categories', CategoryViewSet, basename='categories')
router.register(r'courses', CourseViewSet, basename='courses')
router.register(r'sections', SectionViewSet, basename='sections')
router.register(r'videos', VideoViewSet, basename='videos')
router.register(r'course-progress', CourseProgressViewSet, basename='course-progress')
router.register(r'section-progress', SectionProgressViewSet, basename='section-progress')
router.register(r'missiyas', MissiyaViewSet, basename='missiyas')
router.register(r'vazifas', VazifaBajarishViewSet, basename='vazifas')
router.register(r"category_main", CategoryMainViewSet, basename='category-main')
router.register(r"course_main", CourseMainViewSet, basename='cource-main')
router.register(r"user_one",UserOneViewSet, basename='user-one')
router.register(r"user-platform-credentials", UserPlatformCredentialViewSet, basename="user-platform-credential")
router.register(r'section_one', SectionOneViewSet, basename='SectionOneViewSet')
router.register(r'section_vazifalar', SectionVazifasViewSet, basename='vazifalar_sections')
router.register(r'admin-vazifalar', AdminVazifaApproveViewSet, basename='admin-vazifalar')
router.register(r"video_progres", VideoProgresViews, basename='video-progres')


router.register(r'comments', CommentViewSet, basename='comments')
router.register(r'ratings', VideoRatingViewSet, basename='rating')
router.register(r'quiz', QuizViewSet, basename='quiz')
router.register(r'quiz-results', QuizResultViewSet, basename='quiz-results')
router.register(r'certificates', CertificateViewSet, basename='certificate')
router.register(r'certificate-types', CertificateTypeViewSet, basename='certificate-type')



router.register(r"category-quizzes", CategoryQuizViewSet, basename="category-quiz")
router.register(r"category-quiz-questions", CategoryQuizQuestionViewSet, basename="category-quiz-question")
router.register(r"category-quiz-grants", CategoryQuizGrantViewSet, basename="category-quiz-grant")
if DashboardViewSet is not None:
    router.register(r"dashboard", DashboardViewSet, basename="dashboard")
if MonitoringViewSet is not None:
    router.register(r"monitoring", MonitoringViewSet, basename="monitoring")
if ResultsHistoryViewSet is not None:
    router.register(r"results-history", ResultsHistoryViewSet, basename="results-history")
if ChatViewSet is not None:
    router.register(r"chat", ChatViewSet, basename="chat")


urlpatterns = [
    path("api/material-files/<int:pk>/", material_file, name="material-file"),
    path("api/material-files/<int:pk>/preview/", material_preview, name="material-preview"),
    path("api/face-id/enroll/", FaceEnrollmentAPIView.as_view(), name="face-id-enroll"),
    path('api/token/', MyTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path("api/face-verification/verify/", FaceVerificationAPIView.as_view(), name="face-verification-verify"),
    path("api/video-player/stream/<int:video_id>/", VideoStreamPlayerProxyAPIView.as_view(), name="video-player-stream"),
    path("api/students/", StudentListAPIView.as_view(), name="student-list"),
    path("api/students/public/", PublicStudentListAPIView.as_view(), name="public-student-list"),
    path("api/students/public/verify/", PublicStudentVerificationAPIView.as_view(), name="public-student-verify"),
    path("api/elon/", ElonsListAPIView.as_view(), name="elon-list"),
    path("api/certificates/public/<uuid:public_token>/", certificate_public_view, name="certificate-public"),
    path("api/certificates/public/<uuid:public_token>/file/", certificate_public_file_view, name="certificate-public-file"),
    path("api/reports/group-certificate-word/", GroupCertificateWordAPIView.as_view(), name="group-certificate-word"),
    path("tools/video-player/", video_stream_player_page, name="video-stream-player-page"),

    path('api/', include(router.urls)),
]

if StudentHemisIdRecoveryAPIView is not None:
    urlpatterns.append(
        path("api/auth/recover-hemis-id/", StudentHemisIdRecoveryAPIView.as_view(), name="recover-hemis-id")
    )
if StudentPasswordResetAPIView is not None:
    urlpatterns.extend(
        [
            path("api/auth/reset-password/", StudentPasswordResetAPIView.as_view(), name="reset-password"),
            path("api/students/change-password/", StudentPasswordResetAPIView.as_view(), name="student-change-password"),
        ]
    )
if StudentVerificationAPIView is not None:
    urlpatterns.append(
        path("api/students/verify/", StudentVerificationAPIView.as_view(), name="student-verify")
    )
