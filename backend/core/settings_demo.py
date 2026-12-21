"""Self-contained presentation settings: project files only, no remote services."""

from .settings import *  # noqa: F403
from intellect.secrets import local_secret
import base64
import secrets

DEMO_MODE = True
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or local_secret(BASE_DIR, "django.key")
CREDENTIAL_ENCRYPTION_KEY = os.environ.get("CREDENTIAL_ENCRYPTION_KEY") or local_secret(BASE_DIR, "credentials.key", lambda: base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"))
DEMO_AUTHENTICATOR_ALLOWED = True
AUTHENTICATOR_REGISTRATION_REQUIRED = False
AUTHENTICATOR_DEVICE_BOUND_REQUIRED = False
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_AUTHENTICATION_CLASSES": ["intellect.jwt_backend.VersionedJWTAuthentication"]}
SIMPLE_JWT = {**SIMPLE_JWT, "TOKEN_REFRESH_SERIALIZER": "intellect.jwt_backend.VersionedRefreshSerializer"}
OUTBOUND_INTEGRATIONS_ENABLED = False
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOWED_ORIGINS = [f'http://{host}:{os.environ.get("FRONTEND_PORT", "5173")}' for host in ("localhost", "127.0.0.1")]
WEBAUTHN_ORIGINS = CORS_ALLOWED_ORIGINS
WEBAUTHN_RP_ID = ""
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Strict"
DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]", "testserver"]
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "storage" / "demo.sqlite3",
        "OPTIONS": {"timeout": 30},
    }
}
MEDIA_ROOT = BASE_DIR / "media"
MIGRATION_MODULES = {"main_video": None, "live_quiz": None}
CACHES = {
    name: {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": f"demo-{name}",
        "TIMEOUT": None,
    }
    for name in ("default", "live_quiz")
}
CHANNEL_LAYERS = {}
WEBSOCKETS_ENABLED = False
FACE_VERIFICATION_AUTO_DOWNLOAD_MODELS = False
FACE_ID_LOGIN_ENABLED = True
FACE_VERIFICATION_RESOURCES = {"login", "section_quiz", "category_quiz", "live_quiz"}
FACE_VERIFICATION_BLOCK_ON_FAILURES = False
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
CSRF_TRUSTED_ORIGINS = [
    f"http://{host}:{port}"
    for host in ("localhost", "127.0.0.1")
    for port in (os.environ.get("FRONTEND_PORT", "5173"), os.environ.get("BACKEND_PORT", "8000"))
]
CERTIFICATE_PUBLIC_BASE_URL = f'http://localhost:{os.environ.get("BACKEND_PORT", "8000")}'
