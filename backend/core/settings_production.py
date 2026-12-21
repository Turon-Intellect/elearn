"""Explicit opt-in deployment profile; the local launcher never selects it.

Activate only after supplying deployment-specific environment values. Importing
this module does not connect to a database or start any service.
"""
from .settings import *  # noqa: F403
from intellect.secrets import require_env

DEMO_MODE = False
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_AUTHENTICATION_CLASSES": ["intellect.jwt_backend.VersionedJWTAuthentication"]}
SIMPLE_JWT = {**SIMPLE_JWT, "TOKEN_REFRESH_SERIALIZER": "intellect.jwt_backend.VersionedRefreshSerializer"}
DEBUG = False
SECRET_KEY = require_env("DJANGO_SECRET_KEY")
CREDENTIAL_ENCRYPTION_KEY = require_env("CREDENTIAL_ENCRYPTION_KEY")
ALLOWED_HOSTS = require_env("DJANGO_ALLOWED_HOSTS").split(",")
CSRF_TRUSTED_ORIGINS = require_env("DJANGO_CSRF_TRUSTED_ORIGINS").split(",")
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOWED_ORIGINS = require_env("DJANGO_CORS_ALLOWED_ORIGINS").split(",")
WEBAUTHN_RP_ID = require_env("WEBAUTHN_RP_ID")
WEBAUTHN_ORIGINS = CORS_ALLOWED_ORIGINS
AUTHENTICATOR_DEVICE_BOUND_REQUIRED = True
AUTHENTICATOR_REGISTRATION_REQUIRED = True
DEMO_AUTHENTICATOR_ALLOWED = False
OUTBOUND_INTEGRATIONS_ENABLED = False
FACE_VERIFICATION_AUTO_DOWNLOAD_MODELS = False
DATABASES = {"default": {
    "ENGINE": "django.db.backends.postgresql", "NAME": require_env("DB_NAME"),
    "USER": require_env("DB_USER"), "PASSWORD": require_env("DB_PASSWORD"),
    "HOST": require_env("DB_HOST"), "PORT": os.environ.get("DB_PORT", "5432"), "CONN_MAX_AGE": 60,
}}
SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Strict"
CSRF_COOKIE_SECURE = True
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
if os.environ.get("TRUST_HTTPS_PROXY") == "1":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
if os.environ.get("REDIS_URL"):
    CACHES = {name: {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": os.environ["REDIS_URL"], "KEY_PREFIX": name} for name in ("default", "live_quiz")}
