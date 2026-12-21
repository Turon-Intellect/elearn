from django.conf import settings
import time
from django.db.models import Q
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import TokenError
from .jwt_backend import VersionedJWTAuthentication
from .access import can_view_course, can_manage_course, is_admin

def media_cookie(response, tokens):
    if isinstance(tokens, dict) and tokens.get("access"):
        try:
            token = AccessToken(str(tokens["access"]))
        except TokenError:
            # A token can expire while a slower API response is being built.
            response.delete_cookie("elearn_media", path="/", samesite="Strict")
            return response
        response.set_cookie("elearn_media", str(token), max_age=max(0, int(token["exp"] - time.time())),
            httponly=True, secure=not settings.DEBUG, samesite="Strict", path="/")
    return response


class MediaSessionCookieMiddleware:
    """Restore native image/video access after a page reload with a stored JWT.

    DRF must already have validated the bearer token. Cookies authorize media
    reads only; API authentication continues to require the bearer header.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        auth = getattr(request, "auth", None)
        if response.status_code < 400 and isinstance(auth, AccessToken) and getattr(request.user, "is_authenticated", False):
            raw_token = str(auth)
            if request.COOKIES.get("elearn_media") != raw_token and "elearn_media" not in response.cookies:
                media_cookie(response, {"access": raw_token})
        return response

def media_user(request):
    if getattr(request.user, "is_authenticated", False):
        return request.user
    raw = request.headers.get("Authorization", "")
    raw = raw[7:] if raw.lower().startswith("bearer ") else request.COOKIES.get("elearn_media", "")
    try:
        backend = VersionedJWTAuthentication()
        return backend.get_user(backend.get_validated_token(raw)) if raw else None
    except Exception:
        return None

def authorize_media(request, path):
    from main_video.models import Video, Course, Category, Missiya, Vazifa_bajarish, Certificate, Elons
    # Only media deliberately published in public announcements is anonymous.
    if any(f.name == "file" for f in Elons._meta.fields) and Elons.objects.filter(file=path).exists():
        return True
    user = media_user(request)
    if user is None:
        return False
    if is_admin(user):
        return True
    video = Video.objects.select_related("section__course").filter(video_file=path).first()
    if video:
        return video.check_video_access(user)
    course = Course.objects.filter(img=path).first()
    if course:
        return can_view_course(user, course)
    category = Category.objects.filter(img=path).first()
    if category:
        from .legacy_access import scope_queryset
        return scope_queryset(Category.objects.filter(pk=category.pk), user).exists()
    assignment = Missiya.objects.select_related("section__course").filter(file=path).first()
    if assignment:
        return can_view_course(user, assignment.section.course)
    work = Vazifa_bajarish.objects.select_related("missiya__section__course").filter(file=path).first()
    if work:
        return work.user_id == user.pk or can_manage_course(user, work.missiya.section.course)
    return Certificate.objects.filter(user=user).filter(Q(pdf=path) | Q(qr_code_image=path)).exists()
