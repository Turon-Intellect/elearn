# core/urls.py
from django.contrib import admin
from django.urls import path, include, re_path
from django.http import JsonResponse
from intellect.auth_views import MediaTokenRefreshView as TokenRefreshView
from rest_framework import permissions
from drf_yasg.views import get_schema_view
from drf_yasg import openapi
from core.media_views import media_stream_view
from core.private_storage import private_media_view

# Swagger / Redoc konfiguratsiyasi
schema_view = get_schema_view(
    openapi.Info(
        title="My Project API",
        default_version='v1',
        description="API documentation for my project",
    ),
    public=True,
    permission_classes=(permissions.AllowAny,),
)

urlpatterns = [
    path("api/intellect/", include("intellect.urls")),
    path("private-media/<path:path>", private_media_view, name="private-media"),
    # Swagger va Redoc
    path('swagger<format>.json', schema_view.without_ui(cache_timeout=0), name='schema-json'),
    path('swagger/', schema_view.with_ui('swagger', cache_timeout=0), name='schema-swagger-ui'),
    path('redoc/', schema_view.with_ui('redoc', cache_timeout=0), name='schema-redoc'),

    # JWT token refresh
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('_nested_admin/', include('nested_admin.urls')),

    # Admin panel
    path('admin/', admin.site.urls),

    re_path(r"^media/(?P<path>.*)$", media_stream_view, name="media-stream"),

    # App URLs
    path('quiz/', include('live_quiz.urls')),
    path('video/', include('main_video.urls')),
    path("", include("main_video.urls")),
    path("api/live-quiz/", include("live_quiz.urls")),
    path("api/health/", lambda r: JsonResponse({"ok": True})),
]
