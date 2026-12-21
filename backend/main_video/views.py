from datetime import timedelta

import django_filters
import json
import logging
import math
import os

import requests
from django.conf import settings
from django.db import transaction
from django.db.models import Avg, Case, Count, IntegerField, Max, Q, Sum, When
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Users
from .permissions import IsAdmin, IsTeacherOrAdmin
from .exam_face_access import consume_test_face_entry, assert_test_face_session
from .serializers import ElonsSerializer, FaceVerificationRequestSerializer, StudentPublicSerializer
from .face_verification import (
    FaceVerificationError,
    build_face_verification_status,
    verify_user_face,
)
from main_video.certificate_services import (
    CertificateUploadError,
    ensure_certificate_assets,
)
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema

from main_video.models import *
from main_video.optimized_context import build_quiz_serializer_context, build_video_serializer_context
from main_video.serializers import (
    CertificatePublicSerializer,
    CertificateSerializer,
    CertificateTypeSerializer,
    MyTokenObtainPairSerializer,
    UserModelSerializer,
    UserOneSerializer,
    UserPlatformCredentialSerializer,
    CourseWithProgressSerializer,
    CategoryWithCoursesSerializer,
    SectionWithAccessSerializer,
    CategoryMainSerializer,
    SectionOneSerializer,
    SectionVazifaSerializer,
    VazifaSerializer,
    VideoProgressSerializer,
    VideoWriteSerializer,
    CommentSerializer,
    MissiyaOneSerializer,
    CourseStatisticsSerializer,
    CourseMainSerializer,
    QuizSerializer,
    QuizSubmitSerializer,
    VideosSerializer,
)
from main_video.video_stream import (
    build_range_not_satisfiable_response,
    build_video_stream_response,
)
from main_video.comment_realtime import emit_comment_event, serialize_comment
from main_video.monitoring_services import record_activity

logger = logging.getLogger(__name__)

SMART_VIDEO_MONITORING_URL = "http://smart.akd.uz/api/insertMonitoringData"
SMART_VIDEO_MONITORING_ROUTE = (
    "22-elektron-platformaga-oquv-yuklamasida-nazarda-tutilganidan-tashqari-"
    "mustaqil-ishlab-chiqilgan-va-oquv-jarayonida-foydalanilayotgan-oz-oquv-"
    "uslubiy-majmualarini-modul-dasturi-oquv-kontenti-muammoli-vaziyat-kazus-"
    "test-video-dars-joylashtirgan"
)

def _video_language_meta(raw_value):
    value = str(raw_value or "").strip().lower()
    english_values = {"2", "en", "eng", "english", "ingliz"}
    if value in english_values:
        return {"ball": 10, "tur_id": 1, "language": "english"}
    return {"ball": 5, "tur_id": 2, "language": "uzbek"}

def _build_video_monitoring_payload(request, video):
    user = getattr(request, "user", None)
    if not getattr(user, "is_authenticated", False) or getattr(user, "role", None) != "teacher":
        return None

    hemis_teacher_id = getattr(user, "hemis_teacher_id", None)
    if not hemis_teacher_id or not video.video_file:
        return None
    lang_raw = (
        request.data.get("langId")
        or request.data.get("lang_id")
        or request.data.get("language")
        or request.data.get("language_id")
    )
    language_meta = _video_language_meta(lang_raw)
    video_url = request.build_absolute_uri(video.video_file.url)
    description = (video.small_description or request.data.get("video_desc") or "").strip()
    comment = "e-dars.akadmvd.uz tizimi tomonidan yuborilgan"
    if description:
        comment = f"{description}. {comment}"

    return {
        "user_id": hemis_teacher_id,
        "ball": language_meta["ball"],
        "tur_id": language_meta["tur_id"],
        "havola": video_url,
        "fayl": video_url,
        "kriteriya_id": int(getattr(settings, "SMART_VIDEO_MONITORING_KRITERIYA_ID", 12)),
        "uy_id": int(getattr(settings, "SMART_VIDEO_MONITORING_UY_ID", 4)),
        "status": 0,
        "route": getattr(settings, "SMART_VIDEO_MONITORING_ROUTE", SMART_VIDEO_MONITORING_ROUTE),
        "comment": comment,
    }

def _send_video_monitoring_payload(request, video):
    if getattr(settings, "DEMO_MODE", False):
        return
    payload = _build_video_monitoring_payload(request, video)
    if not payload:
        return
    url = getattr(settings, "SMART_VIDEO_MONITORING_URL", SMART_VIDEO_MONITORING_URL)
    timeout = float(getattr(settings, "SMART_VIDEO_MONITORING_TIMEOUT", 10))
    try:
        response = requests.post(url, data=payload, timeout=timeout)
        response.raise_for_status()
    except requests.RequestException:
        logger.exception("Teacher video monitoring sync failed", extra={"video_id": video.id, "user_id": request.user.id})

def _authenticated_request_user(view):
    if getattr(view, "swagger_fake_view", False):
        return None

    request = getattr(view, "request", None)
    user = getattr(request, "user", None)
    if not getattr(user, "is_authenticated", False):
        return None
    return user

def _safe_record_activity(user, event_type, payload=None, emit_presence=True):
    if not getattr(user, "is_authenticated", False):
        return None, None
    try:
        return record_activity(user, event_type, payload=payload or {}, emit_presence=emit_presence)
    except Exception:
        return None, None


def _normalize_face_validation_payload(value, key=None):
    if isinstance(value, dict):
        return {item_key: _normalize_face_validation_payload(item_value, key=item_key) for item_key, item_value in value.items()}

    if isinstance(value, list):
        if len(value) == 1:
            return _normalize_face_validation_payload(value[0], key=key)
        return [_normalize_face_validation_payload(item, key=key) for item in value]

    if isinstance(value, str):
        lowered = value.lower()
        if lowered in {"none", "null"}:
            return None
        if key in {"verified", "requires_face_verification", "face_id_required", "account_deactivated", "temporarily_blocked"}:
            if lowered == "true":
                return True
            if lowered == "false":
                return False
        if key in {"resource_id", "failure_streak", "daily_failure_count", "remaining_attempts", "log_id"}:
            try:
                return int(value)
            except Exception:
                return value
        if key in {"similarity_score", "similarity_percent", "threshold", "required_similarity_percent"}:
            try:
                return float(value)
            except Exception:
                return str(value)

        return str(value)

    return value

class MyTokenObtainPairView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer
    from intellect.authentication import AuthRate
    throttle_classes = (AuthRate,)
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def post(self, request, *args, **kwargs):
        try:
            response = super().post(request, *args, **kwargs)
            if response.status_code == status.HTTP_200_OK:
                hemis_id = request.data.get("hemis_id")
                user = Users.objects.filter(hemis_id=hemis_id).first()
                if user:
                    _safe_record_activity(
                        user,
                        "login",
                        {
                            "source": "backend",
                            "page": "auth/login",
                            "activity_type": "session",
                            "status": "online",
                        },
                    )
            from intellect.media_access import media_cookie
            return media_cookie(response, response.data)
        except ValidationError as exc:
            return Response(
                _normalize_face_validation_payload(exc.detail),
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            from rest_framework.exceptions import APIException
            if isinstance(exc, APIException):
                return Response(getattr(exc, "payload", exc.detail), status=exc.status_code)
            logger.error("Unexpected login failure: %s", exc.__class__.__name__)
            return Response(
                {
                    "detail": "Login qilishda ichki xatolik yuz berdi.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class UserViewSet(ModelViewSet):
    permission_classes = [IsAdmin]
    queryset = Users.objects.all()
    serializer_class = UserModelSerializer
    parser_classes = (FormParser, MultiPartParser)

class UserOneViewSet(ModelViewSet):
    http_method_names = ["get", "patch", "head", "options"]
    serializer_class = UserOneSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, FormParser, MultiPartParser)

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Users.objects.none()
        return (
            Users.objects.select_related("group")
            .prefetch_related("platform_credentials")
            .filter(hemis_id=self.request.user.hemis_id)
        )

    def _get_me_user(self):
        return (
            Users.objects.select_related("group")
            .prefetch_related("platform_credentials")
            .get(pk=self.request.user.pk)
        )

    def _normalize_platform_credentials_payload(self, raw_payload):
        if raw_payload is None:
            return None

        payload = raw_payload
        if isinstance(payload, list) and len(payload) == 1 and isinstance(payload[0], str):
            payload = payload[0]
        if isinstance(payload, str):
            candidate = payload.strip()
            if not candidate:
                return []
            try:
                payload = json.loads(candidate)
            except ValueError as exc:
                raise ValidationError(
                    {"platform_credentials": "Platform credential ro'yxati JSON formatda yuborilishi kerak."}
                ) from exc

        if isinstance(payload, dict):
            payload = [payload]

        if not isinstance(payload, list):
            raise ValidationError({"platform_credentials": "Platform credentiallar ro'yxat bo'lishi kerak."})

        return payload
    def _sync_platform_credentials(self, user, raw_payload):
        items = self._normalize_platform_credentials_payload(raw_payload)
        if items is None:
            return

        existing_by_id = {item.id: item for item in user.platform_credentials.all()}
        keep_ids = []
        for index, item in enumerate(items, start=1):
            if not isinstance(item, dict):
                raise ValidationError(
                    {"platform_credentials": f"{index}-element object ko'rinishida bo'lishi kerak."}
                )

            credential_id = item.get("id")
            instance = None
            if credential_id not in (None, ""):
                try:
                    credential_id = int(credential_id)
                except (TypeError, ValueError) as exc:
                    raise ValidationError(
                        {"platform_credentials": f"{index}-elementdagi id noto'g'ri."}
                    ) from exc

                instance = existing_by_id.get(credential_id)
                if instance is None:
                    raise ValidationError(
                        {"platform_credentials": f"{index}-elementdagi id sizning profilingizga tegishli emas."}
                    )

            serializer = UserPlatformCredentialSerializer(
                instance=instance,
                data=item,
                partial=bool(instance),
            )
            serializer.is_valid(raise_exception=True)
            credential = serializer.save(user=user)
            keep_ids.append(credential.id)

        user.platform_credentials.exclude(id__in=keep_ids).delete()
    @action(detail=False, methods=["get", "patch"], url_path="me")
    def me(self, request):
        user = self._get_me_user()


        if request.method.lower() == "get":
            return Response(self.get_serializer(user).data)
        payload = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
        credentials_payload = payload.pop("platform_credentials", None)
        with transaction.atomic():
            serializer = self.get_serializer(user, data=payload, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            if credentials_payload is not None:
                self._sync_platform_credentials(user, credentials_payload)

        return Response(self.get_serializer(self._get_me_user()).data)
class UserPlatformCredentialViewSet(ModelViewSet):
    serializer_class = UserPlatformCredentialSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return UserPlatformCredential.objects.none()
        return UserPlatformCredential.objects.filter(user=self.request.user)
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
from .models import (
    Group, Category, Course, CourseProgress, Section, Missiya,
    Vazifa_bajarish, SectionProgress, VideoRating, Comment
)
from .serializers import (
    GroupSerializer, CourseProgressSerializer, MissiyaSerializer, VazifaBajarishSerializer, SectionProgressSerializer,
    VideoRatingSerializer
)
from intellect.legacy_access import ScopedLegacyMixin, scope_queryset

class GroupViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Group.objects.all()
    serializer_class = GroupSerializer
    # permission_classes = [permissions.IsAuthenticated]
class CourseProgressViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = CourseProgress.objects.all()
    serializer_class = CourseProgressSerializer
    # permission_classes = [permissions.IsAuthenticated]
class MissiyaViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Missiya.objects.all()
    serializer_class = MissiyaSerializer
    # permission_classes = [permissions.IsAuthenticated]

class SectionProgressViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = SectionProgress.objects.all()
    serializer_class = SectionProgressSerializer
    permission_classes = [permissions.IsAuthenticated]

class CategoryMainViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class =CategoryMainSerializer
class CourseFilter(django_filters.FilterSet):
    teacher_name = django_filters.CharFilter(method="filter_teacher_name")

    class Meta:
        model = Course
        fields = ["category", "is_blocked"]
    def filter_teacher_name(self, queryset, name, value):
        return queryset.filter(
            Q(teacher__first_name__icontains=value) |
            Q(teacher__last_name__icontains=value)
        ).distinct()
class CourseMainViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Course.objects.all()
    serializer_class = CourseMainSerializer
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    filterset_class = CourseFilter
    search_fields = [
        'title',
        'small_description',
        'author',
        'teacher__first_name',
        'teacher__last_name',
        'teacher__username',
        '=teacher__hemis_id',  # mana shu MUHIM
    ]
    ordering_fields = ['created_at', 'title']
    ordering = ['-created_at']
class CategoryViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategoryWithCoursesSerializer
    def get_serializer_context(self):
        """Request contextini serializer'ga o'tkazish"""
        context = super().get_serializer_context()
        context['request'] = self.request
        return context

class VideoViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Video.objects.select_related("section", "section__course").annotate(views_count=Count("view_events", distinct=True))
    serializer_class = VideosSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = (FormParser, MultiPartParser)
    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return VideoWriteSerializer
        return VideosSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['request'] = self.request
        return context

    def _build_read_context(self, videos):
        return build_video_serializer_context(
            videos,
            request=self.request,
            base_context=super().get_serializer_context(),
        )

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            videos = list(page)
            serializer = VideosSerializer(videos, many=True, context=self._build_read_context(videos))
            return self.get_paginated_response(serializer.data)

        videos = list(queryset)
        serializer = VideosSerializer(videos, many=True, context=self._build_read_context(videos))
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        video = serializer.save()
        _send_video_monitoring_payload(request, video)
        _safe_record_activity(
            request.user,
            "video_created",
            {
                "source": "backend",
                "page": "video_create",
                "activity_type": "video",
                "status": "created",
                "course_id": video.section.course_id,
                "section_id": video.section_id,
                "video_id": video.id,
                "metadata": {
                    "video_title": video.title,
                    "language": _video_language_meta(
                        request.data.get("langId")
                        or request.data.get("lang_id")
                        or request.data.get("language")
                        or request.data.get("language_id")
                    )["language"],
                },
            },
        )
        read_serializer = VideosSerializer(video, context=self._build_read_context([video]))
        headers = self.get_success_headers(read_serializer.data)
        return Response(read_serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def retrieve(self, request, *args, **kwargs):
        video = self.get_object()
        if not video.check_video_access(request.user):
            return Response(
                {
                    "detail": "Bu videoni ko'rish huquqingiz yo'q. Avval oldingi videoni ko'rib bo'lishingiz kerak."
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = VideosSerializer(video, context=self._build_read_context([video]))
        response = Response(serializer.data)
        _safe_record_activity(
            request.user,
            "video_open",
            {
                "source": "backend",
                "page": "video_detail",
                "activity_type": "video",
                "status": "opened",
                "course_id": video.section.course_id,
                "section_id": video.section_id,
                "video_id": video.id,
                "metadata": {
                    "video_title": video.title,
                    "section_title": video.section.title,
                    "course_title": video.section.course.title,
                },
            },
        )
        return response

    @action(detail=True, methods=['get'])
    def stream(self, request, pk=None):
        video = self.get_object()
        return _build_stream_response_for_video(request, request.user, video)

    @action(detail=True, methods=["get", "post"], parser_classes=[JSONParser])
    def playback(self, request, pk=None):
        from .playback_progress import playback_checkpoint
        result = playback_checkpoint(request.user, self.get_object(), request.data if request.method == "POST" else None)
        return Response(result, status=409 if result.get("checkpoint_rejected") else 200)

    @action(detail=True, methods=['post'])
    def mark_as_watched(self, request, pk=None):
        try:
            video = self.get_object()
            user = request.user

            if not video.check_video_access(user):
                return Response({
                    'success': False,
                    'error': "Bu videoni ko'rish huquqingiz yo'q. Avval oldingi videoni ko'rib bo'lishingiz kerak."
                }, status=status.HTTP_403_FORBIDDEN)
            with transaction.atomic():
                from .playback_progress import require_complete_playback
                require_complete_playback(user, video)
                progress, created = VideoProgress.objects.get_or_create(
                    user=user,
                    video=video,
                    defaults={
                        'is_completed': True,
                        'completed_at': timezone.now()
                    }
                )
                if not created and not progress.is_completed:
                    progress.is_completed = True
                    progress.completed_at = timezone.now()
                    progress.save(update_fields=['is_completed', 'completed_at'])
                _, is_new_view = VideoView.objects.get_or_create(
                    user=user,
                    video=video,
                )
               # Shu section ichidagi keyingi videoni ochamiz
                next_video = video.get_next_video()
                section = video.section
                course = section.course
                quiz = Quiz.objects.filter(section=section).first()
                quiz_unlocked = section.has_completed_all_videos(user)
                if quiz:
                    quiz_unlocked = quiz.unlock_for_completed_videos(user)
                self._update_section_progress(user, section)
                self._update_course_progress(user, course)

                section_progress, _ = SectionProgress.objects.get_or_create(
                    user=user,
                    section=section
                )
                course_progress, _ = CourseProgress.objects.get_or_create(
                    user=user,
                    course=course,
                    defaults={
                        'progress_percent': 0,
                        'is_completed': False,
                        'completed_at': None
                    }
                )
            total_views = VideoView.objects.filter(video=video).count()
            return Response({
                'success': True,
                'message': "Video muvaffaqiyatli ko'rib bo'ldingiz",
                'data': {
                    'video_id': video.id,
                    'video_title': video.title,
                    'is_completed': True,
                    'completed_at': progress.completed_at.isoformat() if progress.completed_at else None,
                    'views_count': total_views,
                    'view_registered': is_new_view,
                    'section_progress': section_progress.score_percent,
                    'course_progress': course_progress.progress_percent,
                    'quiz_unlocked': quiz_unlocked,
                    'next_video': {
                        'id': next_video.id if next_video else None,
                        'title': next_video.title if next_video else None,
                        'has_access': next_video.check_video_access(user) if next_video else False
                    } if next_video else None
                }
            })

        except (Http404, APIException):
            raise
        except Exception as e:
            return Response({
                'success': False,
                'error': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    @action(detail=True, methods=['post'])
    def mark_as_unwatched(self, request, pk=None):
        """Videoni ko'rilmagan deb belgilash"""
        try:
            video = self.get_object()
            user = request.user
            # VideoProgress ni o'chirish
            VideoProgress.objects.filter(user=user, video=video).delete()
            # Progresslarni yangilash
            section = video.section
            self._update_section_progress(user, section)
            self._update_course_progress(user, section.course)
            _safe_record_activity(
                user,
                "video_mark_unwatched",
                {
                    "source": "backend",
                    "page": "video_detail",
                    "activity_type": "video",
                    "status": "reset",
                    "course_id": section.course_id,
                    "section_id": section.id,
                    "video_id": video.id,
                    "metadata": {
                        "video_title": video.title,
                    },
                },
            )
            return Response({
                'success': True,
                'message': 'Video koвЂrilmagan deb belgilandi'
            })
        except Exception as e:
            return Response({
                'success': False,
                'error': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    def _update_section_progress(self, user, section):
        videos = Video.objects.filter(section=section)
        total_videos = videos.count()

        section_progress, _ = SectionProgress.objects.get_or_create(
            user=user,
            section=section
        )
        if total_videos == 0:
            section_progress.score_percent = 0
            if not section_progress.is_completed:
                section_progress.completed_at = None
            section_progress.save(update_fields=["score_percent", "completed_at"])
            return

        completed_videos = VideoProgress.objects.filter(
            user=user,
            video__in=videos,
            is_completed=True
        ).count()
        progress_percent = math.floor((completed_videos / total_videos) * 100)
        section_progress.score_percent = progress_percent

        # MUHIM: section quiz pass bo'lmaguncha tugamagan hisoblanadi
        if not section_progress.is_completed:
            section_progress.completed_at = None
        section_progress.save(update_fields=["score_percent", "completed_at"])
    def _update_course_progress(self, user, course):
        sections = Section.objects.filter(course=course)
        total_sections = sections.count()
        if total_sections == 0:
            return
        completed_sections = SectionProgress.objects.filter(
            user=user,
            section__course=course,
            is_completed=True
        ).count()

        progress_percent = math.floor((completed_sections / total_sections) * 100)
        is_completed = progress_percent >= 100
        CourseProgress.objects.update_or_create(
            user=user,
            course=course,
            defaults={
                'progress_percent': progress_percent,
                'is_completed': is_completed,
                'completed_at': timezone.now() if is_completed else None
            }
        )
class SectionViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Section.objects.all()
    serializer_class = SectionWithAccessSerializer
    permission_classes = [IsAuthenticated]
    @action(detail=True, methods=['get'])
    def videos_with_access(self, request, pk=None):
        section = self.get_object()
        videos = Video.objects.filter(section=section).order_by('order')  # order bo'yicha

        result = []
        for video in videos:
            has_access = video.check_video_access(request.user)
            progress = VideoProgress.objects.filter(user=request.user, video=video).first()
            user_progress = {
                'is_completed': progress.is_completed if progress else False,
                'completed_at': progress.completed_at if progress else None
            }
            result.append({
                'id': video.id,
                'title': video.title,
                'order': video.order,
                'has_access': has_access,
                'user_progress': user_progress,
                'is_blocked': (video.is_blocked or not has_access),
                'small_description': video.small_description,
                'video_file': request.build_absolute_uri(video.video_file.url) if (video.video_file and has_access) else None
            })
        return Response(result)
class CourseViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Course.objects.all()
    serializer_class = CourseWithProgressSerializer
    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['request'] = self.request
        return context
    def retrieve(self, request, *args, **kwargs):
        response = super().retrieve(request, *args, **kwargs)
        course = self.get_object()
        _safe_record_activity(
            request.user,
            "course_open",
            {
                "source": "backend",
                "page": "course_detail",
                "activity_type": "course",
                "status": "viewing",
                "course_id": course.id,
                "metadata": {
                    "course_title": course.title,
                },
            },
        )
        return response
    @action(detail=True, methods=['get'])
    def user_progress(self, request, pk=None):
        course = self.get_object()
        user = request.user
        try:
            progress = CourseProgress.objects.get(
                user=user,
                course=course
            )
            serializer = CourseProgressSerializer(progress)
            return Response(serializer.data)
        except CourseProgress.DoesNotExist:
            return Response({
                'progress_percent': 0,
                'is_completed': False,
                'completed_at': None
            })
    @action(detail=True, methods=['get'])
    def statistics(self, request, pk=None):
        """
        Kurs bo'yicha to'liq statistika:
        - Tugatganlar va o'qiyotganlar ro'yxati
        - Foizlar, o'rtacha test ballari va sectiondagi natijalar
        """
        course = self.get_object()
        serializer = CourseStatisticsSerializer(course, context={'request': request})
        return Response(serializer.data)


class SectionOneViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Section.objects.select_related('course', 'course__category')
    serializer_class = SectionOneSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = {
        'course': ['exact'],
        'course__category': ['exact'],
    }
    search_fields = ['title', 'small_description', 'course__title', 'course__category__title']
    ordering_fields = ['order', 'created_at']
    ordering = ['order']
    permission_classes = [IsAuthenticated]
    def retrieve(self, request, *args, **kwargs):
        response = super().retrieve(request, *args, **kwargs)
        section = self.get_object()
        _safe_record_activity(
            request.user,
            "section_open",
            {
                "source": "backend",
                "page": "section_detail",
                "activity_type": "section",
                "status": "opened",
                "course_id": section.course_id,
                "section_id": section.id,
                "metadata": {
                    "section_title": section.title,
                    "course_title": section.course.title,
                },
            },
        )
        return response

    @action(detail=True, methods=['get'])
    @transaction.atomic
    def quiz(self, request, pk=None):
        section = self.get_object()
        quiz = Quiz.objects.filter(section=section).first()
        if not quiz:
            return Response({
                "quiz_exists": False,
                "message": "Bu section uchun quiz mavjud emas"
            }, status=status.HTTP_200_OK)
        allowed, reason, _ = quiz.get_access_state(request.user)
        if not allowed:
            return Response({"detail": reason}, status=403)
        session = QuizSession.objects.get_or_create_active(user=request.user, quiz=quiz)
        consume_test_face_entry(request.user, "section_quiz", quiz.pk, f"section:{session.pk}")
        serializer = QuizSerializer(
            quiz,
            context=build_quiz_serializer_context([quiz], request=request, base_context={
                'request': request, 'quiz_entry_verified': True,
            }),
        )
        _safe_record_activity(
            request.user,
            "section_quiz_open",
            {
                "source": "backend",
                "page": "section_quiz",
                "activity_type": "quiz",
                "status": "opened",
                "course_id": section.course_id,
                "section_id": section.id,
                "section_quiz_id": quiz.id,
                "metadata": {
                    "section_title": section.title,
                    "course_title": section.course.title,
                    "questions_count": quiz.questions_count,
                },
            },
        )
        return Response(serializer.data)
    @action(detail=True, methods=['post'])
    def submit_quiz(self, request, pk=None):
        section = self.get_object()
        quiz_id = request.data.get("quiz_id")

        if quiz_id:
            try:
                quiz = Quiz.objects.get(id=quiz_id, section=section)
            except Quiz.DoesNotExist:
                return Response({"error": "Quiz bu sectionga tegishli emas"}, status=404)
        else:
            quiz = Quiz.objects.filter(section=section).first()
            if not quiz:
                return Response({"detail": "Quiz mavjud emas"}, status=status.HTTP_404_NOT_FOUND)

        can_take_quiz, reason, required_videos = quiz.get_access_state(request.user)
        if not can_take_quiz:
            response_data = {"detail": reason}
            if required_videos:
                first_required_video = required_videos[0]
                response_data["required_video_id"] = first_required_video.id
                response_data["required_video_title"] = first_required_video.title
            return Response(response_data, status=status.HTTP_403_FORBIDDEN)
        serializer = QuizSubmitSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        result = serializer.save(quiz)

        if result.is_passed:
            section_progress, _ = SectionProgress.objects.get_or_create(
                user=request.user,
                section=section
            )
            section_progress.score_percent = 100
            section_progress.is_completed = True
            section_progress.completed_at = timezone.now()
            section_progress.save(update_fields=["score_percent", "is_completed", "completed_at"])
            completed_sections_count = SectionProgress.objects.filter(
                user=request.user,
                section__course=section.course,
                is_completed=True
            ).count()
            total_sections = max(section.course.sections.count(), 1)
            is_course_completed = completed_sections_count == total_sections
            CourseProgress.objects.update_or_create(
                user=request.user,
                course=section.course,
                defaults={
                    "progress_percent": math.floor(completed_sections_count * 100 / total_sections),
                    "is_completed": is_course_completed,
                    "completed_at": timezone.now() if is_course_completed else None,
                }
            )
           # keyingi section faqat quiz passed bo'lsa ochiladi
            section.unlock_next_section()
        return Response({
            "total_questions": result.total_questions,
            "correct_answers": result.correct_answers,
            "percent": result.percent,
            "is_passed": result.is_passed,
            "pass_percent_required": quiz.pass_percent,
            "started_at": result.started_at,
            "finished_at": result.finished_at,
            "message": "Test muvaffaqiyatli topshirildi" if result.is_passed else "Testdan o'tolmadingiz"
        }, status=status.HTTP_200_OK)
    @action(detail=True, methods=['get'])
    def check_quiz_status(self, request, pk=None):
        """Quiz holatini tekshirish"""
        section = self.get_object()
        try:
            quiz = section.quiz
            can_take_quiz, _, missing_videos = quiz.get_access_state(request.user)
            all_watched = len(missing_videos) == 0
            face_status = build_face_verification_status(request.user, "section_quiz", quiz.id)
            required_videos = [
                {
                    "id": video.id,
                    "title": video.title,
                    "order": video.order,
                }
                for video in missing_videos
            ]
            # Oldingi natijani tekshirish (bir nechta attempt bo'lishi mumkin)
            previous_result = (
                QuizResult.objects
                .filter(user=request.user, quiz=quiz)
                .order_by('-finished_at', '-created_at')
                .first()
            )
            has_previous_result = previous_result is not None
            previous_score = previous_result.percent if previous_result else None
            previous_passed = previous_result.is_passed if previous_result else False

            return Response({
                "quiz_exists": True,
                "quiz_id": quiz.id,
                "can_take_quiz": can_take_quiz,
                "all_videos_watched": all_watched,
                "required_videos": required_videos if not all_watched else [],
                "has_previous_result": has_previous_result,
                "previous_score": previous_score,
                "previous_passed": previous_passed,
                "pass_percent": quiz.pass_percent,
                "requires_face_verification": face_status["requires_face_verification"],
                "is_face_verified": face_status["is_face_verified"],
                "face_verification_expires_at": face_status["verified_until"],
            })

        except AttributeError:
            return Response({
                "quiz_exists": False,
                "can_take_quiz": False,
                "message": "Bu section uchun quiz mavjud emas"
            })

    @action(detail=True, methods=['get'])
    def videos(self, request, pk=None):
        """Sectiondagi videolarni access bilan olish"""
        section = self.get_object()
        videos = list(
            Video.objects.filter(section=section)
            .select_related("section", "section__course")
            .order_by('order', 'id')
        )
        video_context = build_video_serializer_context(videos, request=request, base_context={'request': request})
        access_map = video_context.get("video_access_map", {})
        face_status_map = video_context.get("video_face_status_map", {})
        progress_map = video_context.get("video_progress_map", {})
        video_data = []
        for video in videos:
            has_access = bool(access_map.get(video.id, False))
            face_status = face_status_map.get(
                video.id,
                build_face_verification_status(request.user, "video", video.id),
            )
            progress = progress_map.get(video.id)
            video_data.append({
                'id': video.id,
                'title': video.title,
                'order': video.order,
                'has_access': has_access,
                'is_completed': progress.is_completed if progress else False,
                'completed_at': progress.completed_at if progress else None,
                'is_blocked': (video.is_blocked or not has_access),
                'small_description': video.small_description,
                'video_file': (
                    request.build_absolute_uri(video.video_file.url)
                    if (
                        video.video_file
                        and has_access
                    )
                    else None
                ),
                'requires_face_verification': face_status["requires_face_verification"],
                'is_face_verified': face_status["is_face_verified"],
                'face_verification_expires_at': face_status["verified_until"],
            })

        return Response(video_data)
    @action(detail=True, methods=['get'])
    def missiyalar(self, request, pk=None):
        """Sectiondagi missiyalarni olish"""
        section = self.get_object()
        missiyalar = Missiya.objects.filter(section=section)
        serializer = MissiyaOneSerializer(missiyalar, many=True)
        return Response(serializer.data)
    @action(detail=True, methods=['get'])
    def progress(self, request, pk=None):
        """Section uchun user progressini olish"""
        section = self.get_object()
        user = request.user
        try:
            section_progress = SectionProgress.objects.get(user=user, section=section)
            return Response({
                'is_completed': section_progress.is_completed,
                'completed_at': section_progress.completed_at,
                'score_percent': section_progress.score_percent
            })
        except SectionProgress.DoesNotExist:
            return Response({
                'is_completed': False,
                'completed_at': None,
                'score_percent': 0
            })

    @action(detail=True, methods=['get'])
    def full_info(self, request, pk=None):
        """Section to'liq ma'lumotlari"""
        section = self.get_object()
        # Asosiy ma'lumotlar
        section_serializer = self.get_serializer(section)
        data = section_serializer.data

        # Videolar
        videos = list(
            Video.objects.filter(section=section)
            .select_related("section", "section__course")
            .order_by('order', 'id')
        )
        video_serializer = VideosSerializer(
            videos,
            many=True,
            context=build_video_serializer_context(videos, request=request, base_context={'request': request}),
        )
        data['videos_with_access'] = video_serializer.data
       # Quiz holati
        try:
            quiz = section.quiz
            data['has_quiz'] = True
            data['quiz_id'] = quiz.id
            data['quiz_accessible'] = quiz.get_access_state(request.user)[0]
            # вњ… Barcha urinishlarni olish
            all_results = QuizResult.objects.filter(user=request.user, quiz=quiz).order_by('-percent', 'finished_at')
            # eng yuqori natija birinchi, qolganlari tartibini saqlab beradi
            data['quiz_results'] = [
                {
                    'id': r.id,
                    'total_questions': r.total_questions,
                    'correct_answers': r.correct_answers,
                    'percent': r.percent,
                    'is_passed': r.is_passed,
                    'started_at': getattr(r, 'started_at', None),
                    'finished_at': r.finished_at
                }
                for r in all_results
            ]


        except AttributeError:
            data['has_quiz'] = False
            data['quiz_accessible'] = False
            data['quiz_results'] = []
        # Missiyalar
        missiyalar = Missiya.objects.filter(section=section)
        missiya_serializer = MissiyaOneSerializer(missiyalar, many=True)
        data['missiyalar'] = missiya_serializer.data
        # Progress
        try:
            section_progress = SectionProgress.objects.get(user=request.user, section=section)
            data['user_progress'] = {
                'is_completed': section_progress.is_completed,
                'completed_at': section_progress.completed_at,
                'score_percent': section_progress.score_percent
            }
        except SectionProgress.DoesNotExist:
            data['user_progress'] = {
                'is_completed': False,
                'completed_at': None,
                'score_percent': 0
            }
        return Response(data)
def can_start_vazifalar(user, section):
    return section.has_completed_all_videos(user)


def update_section_progress(user, section):
    vazifalar = Vazifa_bajarish.objects.filter(missiya__section=section)
    total_vazifalar = vazifalar.values('missiya').distinct().count()
    if total_vazifalar == 0:
        return
    approved_scores = vazifalar.filter(user=user, is_approved=True).count()
    percent = (approved_scores / total_vazifalar) * 100
    section_progress, _ = SectionProgress.objects.get_or_create(user=user, section=section)
    section_progress.score_percent = percent
    section_progress.is_completed = percent >= 80
    if section_progress.is_completed and not section_progress.completed_at:
        section_progress.completed_at = timezone.now()
    section_progress.save()
    # keyingi sectionni ochish
    if section_progress.is_completed:
        next_section = Section.objects.filter(course=section.course, order__gt=section.order).order_by('order').first()
        if next_section:
            next_section.is_blocked = False
            next_section.save()
    if not section_progress.is_completed:
        section_progress.completed_at = None

    section_progress.save(update_fields=["completed_at"])

class SectionVazifasViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Section.objects.all()
    serializer_class = SectionVazifaSerializer
    permission_classes = [IsAuthenticated]
    @action(detail=True, methods=['get'])
    def vazifalar(self, request, pk=None):
        """Sectiondagi vazifalarni olish"""
        section = self.get_object()
        if not can_start_vazifalar(request.user, section):
            return Response({"error": "Vazifalarni ishlash uchun avval videoni koвЂrishingiz kerak."},
                            status=status.HTTP_403_FORBIDDEN)
        serializer = self.get_serializer(section)
        return Response(serializer.data)

class VazifaBajarishViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Vazifa_bajarish.objects.all()
    serializer_class = VazifaBajarishSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        """User vazifa javobini yuboradi"""
        data = request.data.copy()
        data['user'] = request.user.id
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        # section progressni yangilash
        section = serializer.instance.missiya.section
        update_section_progress(request.user, section)
        _safe_record_activity(
            request.user,
            "assignment_submit",
            {
                "source": "backend",
                "page": "assignment_submit",
                "activity_type": "assignment",
                "status": "submitted",
                "course_id": section.course_id,
                "section_id": section.id,
                "metadata": {
                    "submission_id": serializer.instance.id,
                    "missiya_id": serializer.instance.missiya_id,
                    "has_file": bool(serializer.instance.file),
                },
            },
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Admin vazifani tasdiqlaydi"""
        vazifa = self.get_object()
        if request.user.role != 'admin':
            return Response({"error": "Faqat admin tasdiqlashi mumkin"}, status=status.HTTP_403_FORBIDDEN)

        score = request.data.get('score', 0)
        is_approved = request.data.get('is_approved', True)
        vazifa.score = score
        vazifa.is_approved = is_approved
        vazifa.save()

        # section progressni yangilash
        section = vazifa.missiya.section
        update_section_progress(vazifa.user, section)
        _safe_record_activity(
            request.user,
            "assignment_reviewed",
            {
                "source": "backend",
                "page": "assignment_review",
                "activity_type": "assignment",
                "status": "reviewed",
                "course_id": section.course_id,
                "section_id": section.id,
                "metadata": {
                    "submission_id": vazifa.id,
                    "target_user_id": vazifa.user_id,
                    "score": vazifa.score,
                    "is_approved": vazifa.is_approved,
                },
            },
            emit_presence=False,
        )
        return Response({"success": True, "score": vazifa.score, "is_approved": vazifa.is_approved})

class AdminVazifaApproveViewSet(viewsets.ModelViewSet):
    queryset = Vazifa_bajarish.objects.all()
    serializer_class = VazifaSerializer
    permission_classes = [IsAuthenticated, IsAdmin]
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        submission = self.get_object()
        score = request.data.get('score', 0)
        is_approved = request.data.get('is_approved', True)
        submission.is_approved = is_approved
        submission.score = score
        submission.save()
      # Section progressni tekshirish
        section = submission.missiya.section
        total = section.missiya_set.count() * 1  # har bir missiya uchun 1 ball (yoki foiz)
        approved = Vazifa_bajarish.objects.filter(
            missiya__section=section,
            user=submission.user,
            is_approved=True
        ).count()
        percent = (approved / total) * 100
        if percent >= 80:
            section.unlock_next_section()

        _safe_record_activity(
            request.user,
            "assignment_reviewed",
            {
                "source": "backend",
                "page": "assignment_review",
                "activity_type": "assignment",
                "status": "reviewed",
                "course_id": section.course_id,
                "section_id": section.id,
                "metadata": {
                    "submission_id": submission.id,
                    "target_user_id": submission.user_id,
                    "score": submission.score,
                    "is_approved": submission.is_approved,
                    "percent_completed": percent,
                },
            },
            emit_presence=False,
        )
        return Response({'success': True, 'percent_completed': percent})

class VideoProgresViews(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = VideoProgress.objects.all()
    serializer_class = VideoProgressSerializer
    permission_classes = [IsAuthenticated]
# videolarni kurilgan qilib order bilan qilish kerak
class CommentPagination(PageNumberPagination):
    page_size = 10 # har bir sahifada 5 comment
    page_size_query_param = 'page_size'  # foydalanuvchi ?page_size=10 bilan o'zgartirishi mumkin
    max_page_size = 50

class CommentViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = Comment.objects.all().order_by('-created_at')
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = CommentPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['video']
    def perform_create(self, serializer):
        comment = serializer.save()
        _safe_record_activity(
            self.request.user,
            "comment_add",
            {
                "source": "backend",
                "page": "video_comments",
                "activity_type": "comment",
                "status": "created",
                "course_id": comment.video.section.course_id,
                "section_id": comment.video.section_id,
                "video_id": comment.video_id,
                "metadata": {
                    "comment_id": comment.id,
                    "video_title": comment.video.title,
                    "comment_preview": comment.comment[:120],
                },
            },
        )
        emit_comment_event(
            comment.video_id,
            "comment_created",
            serialize_comment(comment),
        )
    def perform_update(self, serializer):
        comment = serializer.save()
        emit_comment_event(
            comment.video_id,
            "comment_updated",
            serialize_comment(comment),
        )
    def perform_destroy(self, instance):
        comment_payload = serialize_comment(instance)
        video_id = instance.video_id
        super().perform_destroy(instance)
        emit_comment_event(
            video_id,
            "comment_deleted",
            comment_payload,
        )

class RatingPagination(PageNumberPagination):
    page_size = 5
    page_size_query_param = 'page_size'
    max_page_size = 50

class VideoRatingViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = VideoRating.objects.all()
    serializer_class = VideoRatingSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = RatingPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['video']

    def get_queryset(self):
        """Faqat joriy userga tegishli ratinglar"""
        queryset = super().get_queryset()
        user = self.request.user
        if user.is_authenticated:
            # Faqat o'zining ratinglarini ko'rsatish
            return queryset.filter(user=user)
        return queryset.none()
    def create(self, request, *args, **kwargs):
        """Rating yaratish/yangilash"""
        video_id = request.data.get('video')


        if not video_id:
            return Response(
                {"detail": "Video ID kiritilmagan"},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            video = Video.objects.get(id=video_id)
        except Video.DoesNotExist:
            return Response(
                {"detail": "Video topilmadi"},
                status=status.HTTP_404_NOT_FOUND
            )

        # Mavjud ratingni tekshirish
        rating, created = VideoRating.objects.update_or_create(
            user=request.user,
            video=video,
            defaults={'rating': request.data.get('rating')}
        )
        serializer = self.get_serializer(rating)
        _safe_record_activity(
            request.user,
            "rating_set",
            {
                "source": "backend",
                "page": "video_rating",
                "activity_type": "rating",
                "status": "updated" if not created else "created",
                "course_id": video.section.course_id,
                "section_id": video.section_id,
                "video_id": video.id,
                "metadata": {
                    "rating_id": rating.id,
                    "rating": rating.rating,
                    "video_title": video.title,
                },
            },
        )
        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )


class QuizViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]
    def _get_quizzes(self):
        from intellect.access import visible_courses
        return Quiz.objects.select_related('section', 'section__course').filter(section__course__in=visible_courses(self.request.user)).order_by(
            'section__course_id', 'section__order', 'id'
        )
    def list(self, request):
        """Section quizlar ro'yxati"""
        quizzes = list(self._get_quizzes())
        serializer = QuizSerializer(
            quizzes,
            many=True,
            context=build_quiz_serializer_context(quizzes, request=request, base_context={'request': request}),
        )
        return Response(serializer.data)
    @transaction.atomic
    def retrieve(self, request, pk=None):
        try:
            quiz = self._get_quizzes().get(pk=pk)
        except Quiz.DoesNotExist:
            return Response({"detail": "Quiz topilmadi"}, status=status.HTTP_404_NOT_FOUND)


        allowed, reason, _ = quiz.get_access_state(request.user)
        if not allowed:
            return Response({"detail": reason}, status=403)
        session = QuizSession.objects.get_or_create_active(user=request.user, quiz=quiz)
        consume_test_face_entry(request.user, "section_quiz", quiz.pk, f"section:{session.pk}")
        serializer = QuizSerializer(
            quiz,
            context=build_quiz_serializer_context([quiz], request=request, base_context={
                'request': request, 'quiz_entry_verified': True,
            }),
        )
        _safe_record_activity(
            request.user,
            "section_quiz_open",
            {
                "source": "backend",
                "page": "section_quiz",
                "activity_type": "quiz",
                "status": "opened",
                "course_id": quiz.section.course_id,
                "section_id": quiz.section_id,
                "section_quiz_id": quiz.id,
                "metadata": {
                    "section_title": quiz.section.title,
                    "course_title": quiz.section.course.title,
                    "questions_count": quiz.questions_count,
                },
            },
        )
        return Response(serializer.data)
    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        """Frontenddan quiz javoblarini qabul qilish, ball hisoblash va natijani saqlash"""
        try:
            quiz = self._get_quizzes().get(id=pk)
        except Quiz.DoesNotExist:
            return Response({"detail": "Quiz topilmadi"}, status=status.HTTP_404_NOT_FOUND)

        can_take_quiz, reason, _ = quiz.get_access_state(request.user)
        if not can_take_quiz:
            return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)
       # Javoblarni serializer orqali tekshirish
        serializer = QuizSubmitSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        result = serializer.save(quiz)
      # Agar quiz pass bo‘lsa (60% yoki quiz.pass_percent)
        if result.percent >= quiz.pass_percent:
            # SectionProgress update
            section = quiz.section
            section_progress, _ = SectionProgress.objects.get_or_create(user=request.user, section=section)
            section_progress.is_completed = True
            section_progress.completed_at = timezone.now()
            section_progress.save()

            section.unlock_next_section()
        _safe_record_activity(
            request.user,
            "section_quiz_submit",
            {
                "source": "backend",
                "page": "section_quiz",
                "activity_type": "quiz",
                "status": "submitted",
                "course_id": quiz.section.course_id,
                "section_id": quiz.section_id,
                "section_quiz_id": quiz.id,
                "score_percent": result.percent,
                "is_passed": result.is_passed,
                "metadata": {
                    "correct_answers": result.correct_answers,
                    "total_questions": result.total_questions,
                    "pass_percent_required": quiz.pass_percent,
                },
            },
        )
        return Response({
            "quiz_id": quiz.id,
            "section_id": quiz.section.id,
            "total_questions": result.total_questions,
            "correct_answers": result.correct_answers,
            "percent": result.percent,
            "is_passed": result.is_passed,
            "started_at": result.started_at,
            "finished_at": result.finished_at,
        })

class QuizResultViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]
    def list(self, request):
        user = request.user
        # faqat shu userga tegishli natijalar
        queryset = QuizResult.objects.filter(
            user=user,
            quiz__section__isnull=False,
        ).select_related(
            'quiz',
            'quiz__section',
            'quiz__section__course'
        )
        # ?? section bo‘yicha filter
        section_id = request.query_params.get('section')
        if section_id:
            queryset = queryset.filter(quiz__section_id=section_id)
        data = []
        for r in queryset:
            data.append({
                "quiz_id": r.quiz.id,
                "section_id": r.quiz.section.id,
                "section_title": r.quiz.section.title,
                "course_id": r.quiz.section.course.id,
                "course_title": r.quiz.section.course.title,
                "total_questions": r.total_questions,
                "correct_answers": r.correct_answers,
                "percent": r.percent,
                "is_passed": r.is_passed,

                "started_at": r.started_at,
                "finished_at": r.finished_at,
            })
        return Response(data, status=status.HTTP_200_OK)

@receiver(post_save, sender=SectionProgress)
def create_certificate_on_course_completion(sender, instance, created, **kwargs):
    if not instance.is_completed:
        return
    user = instance.user
    course = instance.section.course
    # Kursdagi barcha sectionlar soni
    total_sections = course.sections.count()
    # User tomonidan tugatilgan sectionlar soni
    completed_sections = SectionProgress.objects.filter(
        user=user,
        section__course=course,
        is_completed=True
    ).count()
    # Agar barcha sectionlar tugatilgan bo‘lsa va sertifikat hali yo‘q bo‘lsa
    if total_sections > 0 and completed_sections == total_sections:
        if not Certificate.objects.filter(user=user, course=course).exists():
            Certificate.objects.create(
                user=user,
                course=course,
                category=course.category,
                soha=course.category.title if course.category else None,
                completed_at=instance.completed_at or timezone.now()
            )
            print(f"Sertifikat avtomatik yaratildi: {user.hemis_id} - {course.title}")
class CertificateFilter(django_filters.FilterSet):
    category = django_filters.NumberFilter(field_name='category_id')
    course = django_filters.NumberFilter(field_name='course__id')
    user = django_filters.NumberFilter(field_name='user__id')
    soha = django_filters.CharFilter(field_name='soha', lookup_expr='icontains')
    certificate_type = django_filters.CharFilter(field_name="certificate_type__title", lookup_expr="icontains")
    certificate_type_id = django_filters.NumberFilter(field_name="certificate_type__id")
    class Meta:
        model = Certificate
        fields = ['category', 'course', 'user', 'soha', 'certificate_type', 'certificate_type_id']

class CertificateTypeViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    queryset = CertificateType.objects.all().order_by("title")
    serializer_class = CertificateTypeSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title"]
    ordering_fields = ["title", "created_at"]
    ordering = ["title"]

def certificate_public_file_view(request, public_token):
    certificate = get_object_or_404(Certificate, public_token=public_token)
    if hasattr(certificate, "pdf") and certificate.pdf:
        return FileResponse(certificate.pdf.open("rb"), content_type="application/pdf")
    raise Http404("Certificate fayli topilmadi")

class CertificateViewSet(viewsets.ModelViewSet):
    serializer_class = CertificateSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    filterset_class = CertificateFilter
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]

    search_fields = [
        'course__title',
        'category__title',
        'certificate_type__title',
        'user__hemis_id',
        'user__first_name',
        'user__last_name',
        'soha',
        'qayerdan_oldi',
        'nima_uchun_oldi',
    ]
    ordering_fields = ['completed_at', 'course__title', 'created_at']
    ordering = ['-completed_at', '-created_at']
    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Certificate.objects.none()

        request = getattr(self, "request", None)
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return Certificate.objects.none()

        queryset = Certificate.objects.select_related(
            'course',
            'category',
            'user',
            'certificate_type',
        ).all()
        if user.role == "admin":
            return queryset
        return queryset.filter(user=user)

    def _course_completed_at(self, user, course):
        cp = CourseProgress.objects.filter(user=user, course=course).first()
        if cp and (cp.is_completed or (cp.progress_percent or 0) >= 100):
            return cp.completed_at or timezone.now()

        total_sections = course.sections.count()
        if total_sections <= 0:
            return None

        completed_sections = SectionProgress.objects.filter(
            user=user,
            section__course=course,
            is_completed=True,
        ).count()
        if completed_sections == total_sections:
            return timezone.now()
        return None

    def create(self, request, *args, **kwargs):
        actor = request.user
        course_id = request.data.get('course_id') or request.data.get('course')
        target_user_id = request.data.get('user_id') or request.data.get('user')

        target_user = actor
        if target_user_id:
            try:
                target_user_id = int(target_user_id)
            except (TypeError, ValueError):
                return Response({'error': 'user_id noto‘g‘ri'}, status=400)

            if actor.role == 'admin':
                try:
                    target_user = Users.objects.get(id=target_user_id)
                except Users.DoesNotExist:
                    return Response({'error': 'Target user topilmadi'}, status=404)
            elif target_user_id != actor.id:
                return Response({'error': "Boshqa user uchun sertifikat qo'shish mumkin emas"}, status=403)

        if course_id:
            try:
                course = Course.objects.get(id=course_id)
            except Course.DoesNotExist:
                return Response({'error': 'Course topilmadi'}, status=404)

            completed_at = self._course_completed_at(target_user, course)
            if not completed_at:
                return Response(
                    {'error': "Kurs to'liq tugatilmagan. Sertifikat olish uchun avval course 100% bo'lishi kerak"},
                    status=400
                )

            soha = request.data.get('soha') or (course.category.title if course.category else None)
            defaults = {
                'category': course.category,
                'soha': soha,
                'qayerdan_oldi': request.data.get('qayerdan_oldi') or 'Platforma',
                'qachon_oldi': request.data.get('qachon_oldi'),
                'nima_uchun_oldi': request.data.get('nima_uchun_oldi'),
                'completed_at': completed_at,
            }
            certificate_type_id = request.data.get('certificate_type_id') or request.data.get('certificate_type')
            if certificate_type_id:
                try:
                    defaults['certificate_type'] = CertificateType.objects.get(id=int(certificate_type_id))
                except (CertificateType.DoesNotExist, TypeError, ValueError):
                    return Response({'error': 'certificate_type topilmadi'}, status=404)
            if 'pdf' in request.FILES:
                defaults['pdf'] = request.FILES['pdf']
            if 'file' in request.FILES:
                defaults['pdf'] = request.FILES['file']

            certificate, created = Certificate.objects.get_or_create(
                user=target_user,
                course=course,
                defaults=defaults,
            )

            if not created:
                updated = False
                if soha is not None and certificate.soha != soha:
                    certificate.soha = soha
                    updated = True
                certificate_type_id = request.data.get('certificate_type_id') or request.data.get('certificate_type')
                if certificate_type_id:
                    try:
                        certificate_type = CertificateType.objects.get(id=int(certificate_type_id))
                        if certificate.certificate_type_id != certificate_type.id:
                            certificate.certificate_type = certificate_type
                            updated = True
                    except (CertificateType.DoesNotExist, TypeError, ValueError):
                        return Response({'error': 'certificate_type topilmadi'}, status=404)
                if request.data.get('qayerdan_oldi') is not None:
                    certificate.qayerdan_oldi = request.data.get('qayerdan_oldi')
                    updated = True
                if request.data.get('qachon_oldi') is not None:
                    certificate.qachon_oldi = request.data.get('qachon_oldi')
                    updated = True
                if request.data.get('nima_uchun_oldi') is not None:
                    certificate.nima_uchun_oldi = request.data.get('nima_uchun_oldi')
                    updated = True
                if 'pdf' in request.FILES:
                    certificate.pdf = request.FILES['pdf']
                    updated = True
                if 'file' in request.FILES:
                    certificate.pdf = request.FILES['file']
                    updated = True
                if certificate.category_id != course.category_id:
                    certificate.category = course.category
                    updated = True
                if updated:
                    certificate.save()

            try:
                ensure_certificate_assets(
                    certificate,
                    request=request,
                    generate_pdf_if_missing=False,
                    force_qr=not bool(certificate.qr_code_image),
                )
            except CertificateUploadError as exc:
                return Response({'error': str(exc)}, status=400)

            serializer = self.get_serializer(certificate)
            return Response(serializer.data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

        certificate_type = None
        certificate_type_id = request.data.get('certificate_type_id') or request.data.get('certificate_type')
        if certificate_type_id:
            try:
                certificate_type = CertificateType.objects.get(id=int(certificate_type_id))
            except (CertificateType.DoesNotExist, TypeError, ValueError):
                return Response({'error': 'certificate_type topilmadi'}, status=404)

        certificate = Certificate.objects.create(
            user=target_user,
            course=None,
            category=None,
            certificate_type=certificate_type,
            soha=request.data.get('soha'),
            qayerdan_oldi=request.data.get('qayerdan_oldi') or 'Tashqi sertifikat',
            qachon_oldi=request.data.get('qachon_oldi'),
            nima_uchun_oldi=request.data.get('nima_uchun_oldi'),
            completed_at=timezone.now(),
            pdf=request.FILES.get('pdf') or request.FILES.get('file'),
        )
        try:
            ensure_certificate_assets(
                certificate,
                request=request,
                generate_pdf_if_missing=False,
                force_qr=not bool(certificate.qr_code_image),
            )
        except CertificateUploadError as exc:
            return Response({'error': str(exc)}, status=400)
        serializer = self.get_serializer(certificate)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        instance = serializer.save()
        ensure_certificate_assets(
            instance,
            request=self.request,
            generate_pdf_if_missing=False,
            force_qr=not bool(instance.qr_code_image),
        )

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        ensure_certificate_assets(
            instance,
            request=request,
            generate_pdf_if_missing=False,
            force_qr=not bool(instance.qr_code_image),
        )
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    check_course_param = openapi.Parameter(
        'course_id', openapi.IN_QUERY, description="Course ID", type=openapi.TYPE_INTEGER
    )

    @swagger_auto_schema(
        method='get',
        manual_parameters=[check_course_param],
        responses={200: CertificateSerializer(many=False)}
    )
    @action(detail=False, methods=['get'])
    def check_course(self, request):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return Response({'error': 'course_id kiritilishi kerak'}, status=400)

        try:
            course = Course.objects.get(id=course_id)
        except Course.DoesNotExist:
            return Response({'error': 'Course topilmadi'}, status=404)

        user = request.user
        certificate = (
            Certificate.objects.filter(user=user, course=course)
            .select_related('course', 'category', 'user', 'certificate_type')
            .first()
        )
        has_certificate = certificate is not None
        total_sections = course.sections.count()
        completed_sections = SectionProgress.objects.filter(
            user=user, section__course=course, is_completed=True
        ).count()
        completed_at = self._course_completed_at(user, course)
        can_get_certificate = bool(completed_at) and not has_certificate
        needs_pdf_upload = bool(certificate and not certificate.pdf)

        if not completed_at:
            next_action = "course_not_completed"
        elif not certificate:
            next_action = "create_certificate"
        elif needs_pdf_upload:
            next_action = "render_certificate"
        else:
            next_action = "open_certificate"

        if certificate:
            ensure_certificate_assets(
                certificate,
                request=request,
                generate_pdf_if_missing=False,
                force_qr=not bool(certificate.qr_code_image),
            )

        return Response({
            'course_id': course.id,
            'course_title': course.title,
            'has_certificate': has_certificate,
            'can_get_certificate': can_get_certificate,
            'needs_pdf_upload': needs_pdf_upload,
            'next_action': next_action,
            'completed_sections': completed_sections,
            'total_sections': total_sections,
            'certificate': self.get_serializer(certificate).data if certificate else None,
        })

    @swagger_auto_schema(
        manual_parameters=[
            openapi.Parameter('category', openapi.IN_QUERY, description="Category ID", type=openapi.TYPE_INTEGER),
            openapi.Parameter('course', openapi.IN_QUERY, description="Course ID", type=openapi.TYPE_INTEGER),
            openapi.Parameter('user', openapi.IN_QUERY, description="User ID", type=openapi.TYPE_INTEGER),
            openapi.Parameter('certificate_type', openapi.IN_QUERY, description="Certificate type title", type=openapi.TYPE_STRING),
            openapi.Parameter('certificate_type_id', openapi.IN_QUERY, description="Certificate type ID", type=openapi.TYPE_INTEGER),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

from .models import (
    CategoryQuiz, CategoryQuizQuestion, CategoryQuizSession,
    CategoryQuizAttempt, CategoryQuizGrant
)
from .serializers import (
    CategoryQuizReadSerializer, CategoryQuizWriteSerializer,
    CategoryQuizQuestionWriteSerializer, CategoryQuizQuestionPublicSerializer,
    CategoryQuizSubmitSerializer, CategoryQuizAttemptSerializer,
    CategoryQuizGrantSerializer
)


class CategoryQuizViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    """
    Student:
    - list/retrieve
    - start
    - submit
    - my_attempts

  Teacher/Admin:
    - CRUD quiz
    - grant (user/group)
    - dashboard (stats)
    - attempts list + filters
    - user_history (shu quiz bo'yicha user attemptlari)
    - admin_dashboard (admin only, all quizzes stats)
    """

    queryset = CategoryQuiz.objects.select_related("category", "teacher").all()
    permission_classes = [IsAuthenticated]
    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["request"] = self.request
        return ctx
    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return CategoryQuizWriteSerializer
        return CategoryQuizReadSerializer

    def get_permissions(self):
        # CRUD + grant + dashboards -> teacher/admin
        if self.action in ("create", "update", "partial_update", "destroy", "grant", "dashboard", "attempts", "user_history"):
            return [IsAuthenticated(), IsTeacherOrAdmin()]
        if self.action in ("admin_dashboard",):
            return [IsAuthenticated(), IsAdmin()]
        # student endpoints:
        return [IsAuthenticated()]


    def _assert_manage(self, quiz: CategoryQuiz):
        u = self.request.user
        if u.role == "admin":
            return
        if u.role == "teacher" and quiz.teacher_id == u.id:
            return
        raise PermissionDenied("Faqat quiz egasi teacher yoki admin ruxsatga ega.")


    def perform_create(self, serializer):
        # teacher create qilsa teacher avtomatik set
        u = self.request.user
        if u.role == "teacher":
            serializer.save(teacher=u)
        else:
            serializer.save()
    def perform_update(self, serializer):
        quiz = self.get_object()
        self._assert_manage(quiz)
        # teacher boshqa teacherga oвЂzgartira olmasin (admin oвЂzgartirishi mumkin)
        u = self.request.user
        if u.role == "teacher" and "teacher" in serializer.validated_data:
            serializer.validated_data.pop("teacher", None)
        serializer.save()


    def perform_destroy(self, instance):
        self._assert_manage(instance)
        instance.delete()
    def get_queryset(self):
        qs = super().get_queryset()
        u = _authenticated_request_user(self)
        if not u:
            return qs.none()

        if u.role == "admin":
            return qs
        if u.role == "teacher":
            return qs.filter(teacher=u)
        user_enabled = CategoryQuizGrant.objects.filter(user=u, is_enabled=True).values_list("quiz_id", flat=True)
        group_enabled = CategoryQuizGrant.objects.filter(group_id=u.group_id, is_enabled=True).values_list("quiz_id", flat=True)

        user_denied = CategoryQuizGrant.objects.filter(user=u, is_enabled=False).values_list("quiz_id", flat=True)
        group_denied = CategoryQuizGrant.objects.filter(group_id=u.group_id, is_enabled=False).values_list("quiz_id", flat=True)

        qs = qs.filter(
            Q(access_mode=CategoryQuiz.AccessMode.PUBLIC) |
            Q(id__in=user_enabled) |
            Q(id__in=group_enabled)
        ).exclude(id__in=user_denied).exclude(id__in=group_denied)

        return qs

    @action(detail=True, methods=["get"])
    @transaction.atomic
    def start(self, request, pk=None):
        quiz = self.get_object()
        user = request.user
        now = timezone.now()

        can, reason, meta = quiz.can_start(user, now=now)
        if not can:
            return Response({"success": False, "reason": reason, **meta}, status=status.HTTP_403_FORBIDDEN)
        session = CategoryQuizSession.objects.get_or_create_active(user=user, quiz=quiz)
        consume_test_face_entry(user, "category_quiz", quiz.pk, f"category:{session.pk}")
        ids = session.question_ids or []

        if not ids:
            return Response({"success": False, "reason": "Savollar yoвЂq yoki questions_count=0."}, status=400)
        # ids tartibini saqlab order qilish
        order_case = Case(*[When(id=pk, then=pos) for pos, pk in enumerate(ids)], output_field=IntegerField())
        questions = quiz.category_questions.filter(id__in=ids).order_by(order_case)

        _safe_record_activity(
            user,
            "category_quiz_start",
            {
                "source": "backend",
                "page": "category_quiz",
                "activity_type": "quiz",
                "status": "started",
                "category_quiz_id": quiz.id,
                "course_id": None,
                "metadata": {
                    "quiz_title": quiz.title,
                    "questions_count": quiz.questions_count,
                    "category_id": quiz.category_id,
                },
            },
        )

        return Response({
            "quiz": {
                "id": quiz.id,
                "title": quiz.title,
                "pass_percent": quiz.pass_percent,
                "time_limit_minutes": quiz.time_limit_minutes,
                "questions_count": quiz.questions_count,
            },
            "session": {
                "started_at": session.created_at,
            },
            "questions": CategoryQuizQuestionPublicSerializer(questions, many=True).data
        }, status=200)

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        quiz = self.get_object()
        user = request.user
        from intellect.proctoring import guard_legacy_submission
        guard_legacy_submission(user, quiz, "category")
        now = timezone.now()

        session = CategoryQuizSession.objects.filter(user=user, quiz=quiz, is_submitted=False).order_by("-created_at").first()
        if not session or not session.question_ids:
            return Response({"success": False, "reason": "Active session yoвЂq. start qiling."}, status=400)

        assert_test_face_session(user, "category_quiz", quiz.pk, f"category:{session.pk}")

        if user.role == "student":
            max_a = quiz.effective_max_attempts(user)
            used = quiz.attempts_used(user)
            if used >= max_a:
                return Response({"success": False, "reason": "Urinish limiti tugagan."}, status=403)

        ser = CategoryQuizSubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)

        answers = ser.validated_data["answers"]
        answers_map = {int(x["question_id"]): str(x["answer"]) for x in answers}
        session_ids = list(session.question_ids or [])
        # cheat: sessiondan tashqari savol yuborilmasin
        extra = [qid for qid in answers_map.keys() if qid not in session_ids]
        if extra:
            return Response({"success": False, "reason": "Sessionga kirmaydigan savol yuborilgan (cheat)."}, status=400)
        # correct map
        qs = quiz.category_questions.filter(id__in=session_ids).values_list("id", "correct_answer")
        correct_map = {qid: str(ans) for qid, ans in qs}

        existing_ids = [qid for qid in session_ids if qid in correct_map]
        total_questions = len(existing_ids)

        if total_questions == 0:
            # savollar o'zgargan/ochib yuborilgan - sessionni yangilab beramiz
            CategoryQuizSession.objects.get_or_create_active(user=user, quiz=quiz)
            return Response({"success": False, "reason": "Savollar yangilangan. Quizni qayta start qiling."}, status=409)

        correct_answers = 0
        for qid in existing_ids:
            if answers_map.get(qid) is not None and correct_map.get(qid) == answers_map.get(qid):
                correct_answers += 1
        percent = (correct_answers / total_questions) * 100 if total_questions else 0
        # time rules: time_limit + (optional) available_until
        time_exceeded = False
        if quiz.time_limit_minutes:
            expires_at = session.created_at + timedelta(minutes=int(quiz.time_limit_minutes))
            if now > expires_at:
                time_exceeded = True
        # musobaqa tugagan bo'lsa ham time_exceeded deb belgilaymiz
        if quiz.available_until and now > quiz.available_until:
            time_exceeded = True
        is_passed = (percent >= quiz.pass_percent) and (not time_exceeded)
        attempt = CategoryQuizAttempt.objects.create(
            user=user,
            quiz=quiz,
            total_questions=total_questions,
            correct_answers=correct_answers,
            percent=percent,
            is_passed=is_passed,
            time_exceeded=time_exceeded,
            question_ids=session_ids,
            started_at=session.created_at,
            finished_at=now
        )

        # session yopiladi
        session.is_submitted = True
        session.submitted_at = now
        session.save(update_fields=["is_submitted", "submitted_at"])
        # remaining
        if user.role == "student":
            max_a = quiz.effective_max_attempts(user)
            used = quiz.attempts_used(user)  # attempt yaratildi, count oshdi
            remaining = max(0, max_a - used)
        else:
            remaining = None
        best = CategoryQuizAttempt.objects.filter(user=user, quiz=quiz).order_by("-percent", "-created_at").first()
        best_percent = best.percent if best else percent
        _safe_record_activity(
            user,
            "category_quiz_submit",
            {
                "source": "backend",
                "page": "category_quiz",
                "activity_type": "quiz",
                "status": "submitted",
                "category_quiz_id": quiz.id,
                "score_percent": percent,
                "is_passed": is_passed,
                "metadata": {
                    "attempt_id": attempt.id,
                    "total_questions": total_questions,
                    "correct_answers": correct_answers,
                    "remaining_attempts": remaining,
                    "best_percent": best_percent,
                    "time_exceeded": time_exceeded,
                },
            },
        )
        return Response({
            "success": True,
            "attempt": CategoryQuizAttemptSerializer(attempt).data,
            "best_percent": best_percent,
            "remaining_attempts": remaining
        }, status=200)
    @action(detail=True, methods=["get"])
    def my_attempts(self, request, pk=None):
        quiz = self.get_object()
        user = request.user
        qs = CategoryQuizAttempt.objects.filter(quiz=quiz, user=user).select_related("user","user__group").order_by("-created_at")
        return Response({
            "quiz_id": quiz.id,
            "attempts_count": qs.count(),
            "attempts": CategoryQuizAttemptSerializer(qs, many=True).data
        }, status=200)
    @action(detail=True, methods=["post"])
    def grant(self, request, pk=None):
        """
        Teacher/Admin user yoki group uchun:
        - enable/disable
        - max_attempts set
        - add_attempts (increment)
        Body:
        {"user_id": 12, "is_enabled": true, "max_attempts": 3}
        {"group_id": 5, "add_attempts": 1}
        """
        quiz = self.get_object()
        self._assert_manage(quiz)

        actor = request.user

        user_id = request.data.get("user_id")
        group_id = request.data.get("group_id")
        if bool(user_id) == bool(group_id):
            return Response({"detail": "Faqat user_id yoki group_id dan bittasini yuboring."}, status=400)
        target_kwargs = {"quiz": quiz}
        if user_id:
            try:
                target_kwargs["user_id"] = int(user_id)
            except Exception:
                return Response({"detail": "user_id notoвЂgвЂri"}, status=400)
        else:
            try:
                target_kwargs["group_id"] = int(group_id)
            except Exception:
                return Response({"detail": "group_id notoвЂgвЂri"}, status=400)
        grant_obj, _ = CategoryQuizGrant.objects.get_or_create(
            **target_kwargs,
            defaults={"is_enabled": True, "max_attempts": None, "created_by": actor}
        )
        # update fields
        if "is_enabled" in request.data:
            grant_obj.is_enabled = bool(request.data.get("is_enabled"))

        if "max_attempts" in request.data:
            try:
                v = request.data.get("max_attempts")
                grant_obj.max_attempts = None if v is None else int(v)
            except Exception:
                return Response({"detail": "max_attempts notoвЂgвЂri"}, status=400)
        if "add_attempts" in request.data:
            try:
                add_n = int(request.data.get("add_attempts"))
            except Exception:
                return Response({"detail": "add_attempts notoвЂgвЂri"}, status=400)
            if add_n <= 0:
                return Response({"detail": "add_attempts > 0 boвЂlishi kerak"}, status=400)

            base = grant_obj.max_attempts if grant_obj.max_attempts is not None else quiz.max_attempts_per_user
            grant_obj.max_attempts = int(base) + add_n

        grant_obj.created_by = actor
        grant_obj.save()

        meta = {}
        if grant_obj.user_id:
            target_user = Users.objects.get(id=grant_obj.user_id)
            meta = {
                "attempts_used": quiz.attempts_used(target_user),
                "max_attempts": quiz.effective_max_attempts(target_user),
                "remaining_attempts": max(0, quiz.effective_max_attempts(target_user) - quiz.attempts_used(target_user))
            }
        return Response({
            "success": True,
            "grant": CategoryQuizGrantSerializer(grant_obj).data,
            **meta
        }, status=200)

    @action(detail=True, methods=["get"])
    def dashboard(self, request, pk=None):
        """
        Quiz boвЂyicha umumiy statistika + group breakdown.
        """
        quiz = self.get_object()
        self._assert_manage(quiz)


        attempts = CategoryQuizAttempt.objects.filter(quiz=quiz).select_related("user","user__group")

        total_attempts = attempts.count()
        unique_students = attempts.values("user_id").distinct().count()
        avg_percent = attempts.aggregate(avg=Avg("percent"))["avg"] or 0
        passed_count = attempts.filter(is_passed=True).count()
        pass_rate = (passed_count / total_attempts * 100) if total_attempts else 0
        best_percent = attempts.aggregate(mx=Max("percent"))["mx"] or 0
        # group breakdown
        grp_rows = attempts.values("user__group_id", "user__group__name").annotate(
            attempts_count=Count("id"),
            students_count=Count("user_id", distinct=True),
            avg_percent=Avg("percent"),
            best_percent=Max("percent"),
            passed_count=Count("id", filter=Q(is_passed=True)),
        ).order_by("-attempts_count")
        groups = []
        for r in grp_rows:
            a = r["attempts_count"] or 0
            p = r["passed_count"] or 0
            groups.append({
                "group_id": r["user__group_id"],
                "group_name": r["user__group__name"] or "No group",
                "attempts_count": a,
                "students_count": r["students_count"] or 0,
                "avg_percent": round(float(r["avg_percent"] or 0), 2),
                "best_percent": round(float(r["best_percent"] or 0), 2),
                "pass_rate": round((p / a * 100) if a else 0, 2),
            })
        return Response({
            "quiz": {
                    "id": quiz.id,
                "title": quiz.title,
                "category_id": quiz.category_id,
                "teacher_id": quiz.teacher_id,
                "access_mode": quiz.access_mode,
                "is_blocked": quiz.is_blocked,
                "available_from": quiz.available_from,
                "available_until": quiz.available_until,
                "pass_percent": quiz.pass_percent,
                "time_limit_minutes": quiz.time_limit_minutes,
                "questions_count": quiz.questions_count,
                "max_attempts_per_user": quiz.max_attempts_per_user,
            },
            "stats": {
                "total_attempts": total_attempts,
                "unique_students": unique_students,
                "avg_percent": round(float(avg_percent), 2),
                "best_percent": round(float(best_percent), 2),
                "pass_rate": round(float(pass_rate), 2),
            },
            "groups": groups
        }, status=200)
    @action(detail=True, methods=["get"])
    def attempts(self, request, pk=None):
        """
        attempts list, filter:
        ?user_id=..  (shu userning hamma urinishlari)
        ?group_id=.. (shu group urinishlari)
        """
        quiz = self.get_object()
        self._assert_manage(quiz)

        qs = CategoryQuizAttempt.objects.filter(quiz=quiz).select_related("user","user__group").order_by("-created_at")
        user_id = request.query_params.get("user_id")
        group_id = request.query_params.get("group_id")
        if user_id:
            qs = qs.filter(user_id=user_id)
        if group_id:
            qs = qs.filter(user__group_id=group_id)
        return Response({
            "quiz_id": quiz.id,
            "count": qs.count(),
            "results": CategoryQuizAttemptSerializer(qs, many=True).data
        }, status=200)
    @action(detail=True, methods=["get"])
    def user_history(self, request, pk=None):
    
        quiz = self.get_object()
        self._assert_manage(quiz)
        user_id = request.query_params.get("user_id")
        if not user_id:
            return Response({"detail": "user_id kerak"}, status=400)
        qs = CategoryQuizAttempt.objects.filter(quiz=quiz, user_id=user_id).select_related("user","user__group").order_by("-created_at")
        if not qs.exists():
            return Response({"quiz_id": quiz.id, "user_id": int(user_id), "attempts_count": 0, "attempts": []}, status=200)
        avg_percent = qs.aggregate(avg=Avg("percent"))["avg"] or 0
        best_percent = qs.aggregate(mx=Max("percent"))["mx"] or 0
        passed = qs.filter(is_passed=True).count()
        total = qs.count()
        pass_rate = (passed / total * 100) if total else 0
        u = qs.first().user
        return Response({
            "quiz_id": quiz.id,
            "user": {
                "id": u.id,
                "hemis_id": u.hemis_id,
                "first_name": u.first_name,
                "last_name": u.last_name,
                "group": {"id": u.group_id, "name": getattr(u.group, "name", None)} if u.group_id else None
            },
            "stats": {
                "attempts_count": total,
                "avg_percent": round(float(avg_percent), 2),
                "best_percent": round(float(best_percent), 2),
                "pass_rate": round(float(pass_rate), 2),
            },
            "attempts": CategoryQuizAttemptSerializer(qs, many=True).data
        }, status=200)

    @action(detail=False, methods=["get"])
    def admin_dashboard(self, request):
        """
        Admin uchun: hamma quizlar boвЂyicha summary.
        Filters:
        ?teacher_id=
        ?category_id=
        """
        qs = CategoryQuiz.objects.select_related("category","teacher").all()

        teacher_id = request.query_params.get("teacher_id")
        category_id = request.query_params.get("category_id")
        if teacher_id:
            qs = qs.filter(teacher_id=teacher_id)
        if category_id:
            qs = qs.filter(category_id=category_id)
        # annotate stats
        qs = qs.annotate(
            total_attempts=Count("category_attempts"),
            unique_students=Count("category_attempts__user", distinct=True),
            avg_percent=Avg("category_attempts__percent"),
            passed_attempts=Sum(Case(When(category_attempts__is_passed=True, then=1), default=0, output_field=IntegerField())),
            best_percent=Max("category_attempts__percent"),
        ).order_by("-total_attempts", "-created_at")

        data = []
        for q in qs:
            total = q.total_attempts or 0
            passed = q.passed_attempts or 0
            pass_rate = (passed / total * 100) if total else 0
            data.append({
                "quiz": {
                    "id": q.id,
                    "title": q.title,
                    "category": {"id": q.category_id, "title": getattr(q.category, "title", None)},
                    "teacher": {
                        "id": q.teacher_id,
                        "hemis_id": getattr(q.teacher, "hemis_id", None),
                        "first_name": getattr(q.teacher, "first_name", None),
                        "last_name": getattr(q.teacher, "last_name", None),
                    } if q.teacher_id else None,
                    "access_mode": q.access_mode,
                    "is_blocked": q.is_blocked,
                    "available_from": q.available_from,
                    "available_until": q.available_until,
                },
                "stats": {
                    "total_attempts": total,
                    "unique_students": q.unique_students or 0,
                    "avg_percent": round(float(q.avg_percent or 0), 2),
                    "best_percent": round(float(q.best_percent or 0), 2),
                    "pass_rate": round(float(pass_rate), 2),
                }
            })
        return Response({"count": len(data), "results": data}, status=200)

class CategoryQuizQuestionViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    """
    Savollar CRUD: teacher/admin.
    Teacher faqat o'z quizi savollarini boshqaradi.
    """
    queryset = CategoryQuizQuestion.objects.select_related("quiz").all()
    serializer_class = CategoryQuizQuestionWriteSerializer
    permission_classes = [IsAuthenticated, IsTeacherOrAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["quiz"]

    def get_queryset(self):
        qs = super().get_queryset()
        u = _authenticated_request_user(self)
        if not u:
            return qs.none()

        # Backward compatible: both ?quiz= and ?quiz_id= accepted.
        quiz_id = self.request.query_params.get("quiz") or self.request.query_params.get("quiz_id")
        if quiz_id:
            qs = qs.filter(quiz_id=quiz_id)
        if u.role == "admin":
            return qs
        return qs.filter(quiz__teacher=u)

    def perform_create(self, serializer):
        quiz = serializer.validated_data["quiz"]
        u = self.request.user
        if u.role == "teacher" and quiz.teacher_id != u.id:
            raise PermissionDenied("Faqat o'z quizingizga savol qo'sha olasiz.")
        serializer.save()

    def perform_update(self, serializer):
        obj = self.get_object()
        u = self.request.user
        if u.role == "teacher" and obj.quiz.teacher_id != u.id:
            raise PermissionDenied("Faqat o'z quizingiz savolini o'zgartira olasiz.")
        serializer.save()

    def perform_destroy(self, instance):
        u = self.request.user
        if u.role == "teacher" and instance.quiz.teacher_id != u.id:
            raise PermissionDenied("Faqat o'z quizingiz savolini o'chira olasiz.")
        instance.delete()

class CategoryQuizGrantViewSet(ScopedLegacyMixin, viewsets.ModelViewSet):
    """
    Grant CRUD (user/group): teacher/admin.
    Teacher faqat o'z quizi grantlarini boshqaradi.
    """
    queryset = CategoryQuizGrant.objects.select_related("quiz","user","group","created_by").all()
    serializer_class = CategoryQuizGrantSerializer
    permission_classes = [IsAuthenticated, IsTeacherOrAdmin]

    def get_queryset(self):
        qs = super().get_queryset()
        u = _authenticated_request_user(self)
        if not u:
            return qs.none()
        quiz_id = self.request.query_params.get("quiz")
        if quiz_id:
            qs = qs.filter(quiz_id=quiz_id)

        if u.role == "admin":
            return qs

        return qs.filter(quiz__teacher=u)
    def perform_create(self, serializer):
        u = self.request.user
        quiz = serializer.validated_data["quiz"]
        if u.role == "teacher" and quiz.teacher_id != u.id:
            raise PermissionDenied("Faqat o'z quizingizga grant bera olasiz.")
        serializer.save(created_by=u)

    def perform_update(self, serializer):
        obj = self.get_object()
        u = self.request.user
        if u.role == "teacher" and obj.quiz.teacher_id != u.id:
            raise PermissionDenied("Faqat o'z quizingiz grantini o'zgartira olasiz.")
        serializer.save(created_by=u)


class StudentListAPIView(ListAPIView):
    serializer_class = StudentPublicSerializer
    permission_classes = [permissions.IsAuthenticated]
    def get_queryset(self):
        from intellect.access import visible_students
        queryset = visible_students(self.request.user).select_related("group")
        group = self.request.query_params.get("group")
        kurs = self.request.query_params.get("kurs")
        search = (self.request.query_params.get("search") or "").strip()
        if group:
            queryset = queryset.filter(group__name__icontains=group)
        if kurs:
            queryset = queryset.filter(kurs=kurs)
        if search:
            queryset = queryset.filter(
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search)
            )
        return queryset.order_by("first_name", "last_name")
class ElonsListAPIView(ListAPIView):
    serializer_class = ElonsSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = Elons.objects.order_by("-created_at", "-id")
        if getattr(settings, "DEMO_MODE", False):
            available_ids = [
                item.id for item in queryset
                if any(file and file.storage.exists(file.name) for file in (item.video, item.rasm))
            ]
            queryset = queryset.filter(id__in=available_ids)
        return queryset[:10]


def _face_verification_response_payload(status_data, resource_type, resource_id):
    return {
        "resource_type": resource_type,
        "resource_id": int(resource_id),
        "requires_face_verification": status_data["requires_face_verification"],
        "is_face_verified": status_data["is_face_verified"],
        "face_verification_expires_at": status_data["verified_until"],
        "temporarily_blocked": status_data.get("is_temporarily_blocked", False),
        "face_verification_blocked_until": status_data.get("blocked_until"),
        "daily_failure_count": status_data.get("daily_failure_count", 0),
        "remaining_attempts": status_data.get("remaining_attempts"),
    }


def _attach_face_verification_resource_payload(request, result):
    resource_type = result.get("resource_type")
    resource_id = result.get("resource_id")

    if resource_type == "video":
        stream_url = None
        detail_url = request.build_absolute_uri(f"/api/videos/{int(resource_id)}/")
        try:
            video = Video.objects.select_related("section", "section__course").get(id=resource_id)
            if video.video_file and video.check_video_access(request.user):
                stream_url = request.build_absolute_uri(video.video_file.url)
        except (Video.DoesNotExist, ValueError, TypeError):
            stream_url = None

        result["video_file"] = stream_url
        result["video_stream_url"] = stream_url
        result["video_detail_url"] = detail_url

    return result


def _face_verification_block_response(request, resource_type, resource_id, detail=None):
    status_data = build_face_verification_status(request.user, resource_type, resource_id)
    if not status_data["requires_face_verification"] or status_data["is_face_verified"]:
        return None

    payload = _face_verification_response_payload(status_data, resource_type, resource_id)
    payload["detail"] = detail or "FaceID tasdiqlash kerak."
    return Response(payload, status=status.HTTP_403_FORBIDDEN)


def _build_stream_response_for_video(request, user, video):
    if not video.check_video_access(user):
        return Response(
            {
                "detail": "Bu videoni ko'rish huquqingiz yo'q. Avval oldingi videoni ko'rib bo'lishingiz kerak."
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    if not video.video_file:
        return Response(
            {"detail": "Video fayli topilmadi."},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        file_path = video.video_file.path
    except (NotImplementedError, ValueError):
        return Response(
            {"detail": "Video fayl manzili aniqlanmadi."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if not os.path.exists(file_path):
        return Response(
            {"detail": "Video fayli serverda mavjud emas."},
            status=status.HTTP_404_NOT_FOUND,
        )

    range_header = request.headers.get("Range")
    try:
        return build_video_stream_response(file_path, range_header=range_header)
    except ValueError:
        return build_range_not_satisfiable_response(os.path.getsize(file_path))


def _resolve_video_player_user(request):
    raw_token = ""
    auth_header = str(request.headers.get("Authorization", "") or "").strip()
    if auth_header.lower().startswith("bearer "):
        raw_token = auth_header.split(" ", 1)[1].strip()
    if not raw_token:
        return None, Response(
            {"detail": "JWT token kerak. Sahifadagi token maydonini to'ldiring."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    from intellect.jwt_backend import VersionedJWTAuthentication
    jwt_auth = VersionedJWTAuthentication()
    try:
        validated_token = jwt_auth.get_validated_token(raw_token)
        user = jwt_auth.get_user(validated_token)

        from django.core.cache import cache
        token_session_id = validated_token.get("session_id")
        valid_session_id = cache.get(f"user_session_{user.id}")
        if valid_session_id and valid_session_id != token_session_id:
            return None, Response(
                {"detail": "Siz boshqa qurilmadan kirdingiz. Joriy seans yopildi."},
                status=status.HTTP_403_FORBIDDEN,
            )
    except Exception:
        return None, Response(
            {"detail": "JWT token noto'g'ri yoki eskirgan."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not getattr(user, "is_active", False):
        return None, Response(
            {"detail": "Foydalanuvchi faol emas."},
            status=status.HTTP_403_FORBIDDEN,
        )

    return user, None


def video_stream_player_page(request):
    return render(
        request,
        "main_video/video_stream_player.html",
        {
            "default_video_id": str(request.GET.get("video_id") or "").strip(),
            "default_token": str(request.GET.get("token") or "").strip(),
        },
    )


class VideoStreamPlayerProxyAPIView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request, video_id, *args, **kwargs):
        user, error_response = _resolve_video_player_user(request)
        if error_response is not None:
            return error_response

        video = get_object_or_404(
            Video.objects.select_related("section", "section__course"),
            id=video_id,
        )
        return _build_stream_response_for_video(request, user, video)


class FaceVerificationAPIView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def post(self, request, *args, **kwargs):
        serializer = FaceVerificationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            result = verify_user_face(
                user=request.user,
                resource_type=serializer.validated_data["resource_type"],
                resource_id=serializer.validated_data["resource_id"],
                selfie_file=serializer.validated_data.get("selfie"),
                selfie_base64=serializer.validated_data.get("selfie_base64"),
                request=request,
            )
        except FaceVerificationError as exc:
            return Response(
                {
                    "verified": False,
                    "detail": exc.message,
                    "resource_type": serializer.validated_data["resource_type"],
                    "resource_id": serializer.validated_data["resource_id"],
                    "similarity_score": None,
                    "similarity_percent": None,
                    "threshold": None,
                    "required_similarity_percent": None,
                },
                status=exc.status_code,
            )
        except Exception:
            return Response(
                {
                    "verified": False,
                    "detail": "FaceID tekshirishda ichki xatolik yuz berdi. Bazadagi rasm va yuborilgan selfie formatini tekshiring.",
                    "resource_type": serializer.validated_data["resource_type"],
                    "resource_id": serializer.validated_data["resource_id"],
                    "similarity_score": None,
                    "similarity_percent": None,
                    "threshold": None,
                    "required_similarity_percent": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        response_status = status.HTTP_200_OK if result["verified"] else status.HTTP_403_FORBIDDEN
        result = _attach_face_verification_resource_payload(request, result)
        return Response(result, status=response_status)
