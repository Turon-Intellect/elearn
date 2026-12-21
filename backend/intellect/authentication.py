"""Single-use WebAuthn ceremonies. Biometric images stay on the authenticator."""
import json
import secrets
from datetime import timedelta
from urllib.parse import urlsplit
from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import APIException, AuthenticationFailed, PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from webauthn import generate_registration_options, generate_authentication_options, options_to_json, verify_registration_response, verify_authentication_response
from webauthn.helpers import bytes_to_base64url, base64url_to_bytes
from webauthn.helpers.structs import AuthenticatorSelectionCriteria, UserVerificationRequirement, PublicKeyCredentialDescriptor
from .access import is_admin
from .audit import audit
from .models import AuthChallenge, RegisteredAuthenticator, SecurityState, DeviceResetRequest

class AuthRate(AnonRateThrottle):
    rate = "12/min"

class UserAuthRate(UserRateThrottle):
    rate = "20/min"

class AuthenticatorRequired(APIException):
    status_code = 428
    default_code = "authenticator_required"
    def __init__(self, payload):
        self.payload = payload
        super().__init__("Autentifikator bilan tasdiqlang.")

def session_version(user):
    return SecurityState.objects.filter(user=user).values_list("session_version", flat=True).first() or 0

class VersionedJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if validated_token.get("sv", 0) != session_version(user):
            raise AuthenticationFailed("Sessiya bekor qilingan. Qayta kiring.")
        return user

class VersionedRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        token = RefreshToken(attrs["refresh"])
        from main_video.models import Users
        user = Users.objects.filter(pk=token["user_id"], is_active=True).first()
        if not user or token.get("sv", 0) != session_version(user):
            raise AuthenticationFailed("Sessiya bekor qilingan. Qayta kiring.")
        return super().validate(attrs)

def origin_context(request):
    origin = request.headers.get("Origin", "")
    if not origin or origin not in getattr(settings, "WEBAUTHN_ORIGINS", []):
        raise PermissionDenied("WebAuthn uchun ushbu manzil ruxsat etilmagan.")
    hostname = urlsplit(origin).hostname
    rp = getattr(settings, "WEBAUTHN_RP_ID", "") or hostname
    if hostname != rp and not hostname.endswith("." + rp):
        raise PermissionDenied("Autentifikator domeni mos emas.")
    return origin, rp

def challenge_options(request, user, purpose):
    origin, rp = origin_context(request)
    credential = RegisteredAuthenticator.objects.filter(user=user, revoked_at__isnull=True).first()
    if purpose == "register" and credential:
        raise serializers.ValidationError("Hisobga autentifikator bog‘langan. Almashtirish so‘rovini yuboring.")
    challenge = AuthChallenge.objects.create(user=user, purpose=purpose, mode="webauthn", origin=origin, rp_id=rp,
        challenge=secrets.token_bytes(32), expires_at=timezone.now() + timedelta(minutes=5), context={"sv": session_version(user)})
    if purpose == "register":
        options = generate_registration_options(rp_id=rp, rp_name="E-Learning Intellekt", user_id=str(user.pk).encode(),
            user_name=user.hemis_id or user.username, challenge=bytes(challenge.challenge),
            authenticator_selection=AuthenticatorSelectionCriteria(user_verification=UserVerificationRequirement.REQUIRED))
    else:
        if not credential or credential.rp_id != rp:
            raise PermissionDenied("Ro‘yxatga olingan autentifikator yoki domen mos emas.")
        options = generate_authentication_options(rp_id=rp, challenge=bytes(challenge.challenge),
            allow_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(credential.credential_id))],
            user_verification=UserVerificationRequirement.REQUIRED)
    return {"challenge_id": str(challenge.pk), "purpose": purpose, "options": json.loads(options_to_json(options))}

def login_gate(user, request):
    if RegisteredAuthenticator.objects.filter(user=user, revoked_at__isnull=True).exists():
        raise AuthenticatorRequired({"authenticator_required": True, **challenge_options(request, user, "login")})
    state = SecurityState.objects.filter(user=user).first()
    if getattr(settings, "AUTHENTICATOR_REGISTRATION_REQUIRED", False) or (state and state.device_required):
        raise AuthenticatorRequired({"authenticator_required": True, **challenge_options(request, user, "register")})

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def security_status(request):
    obj = RegisteredAuthenticator.objects.filter(user=request.user, revoked_at__isnull=True).first()
    return Response({"registered": bool(obj), "name": obj.name if obj else None, "backup_eligible": obj.backup_eligible if obj else None,
        "device_bound_required": getattr(settings, "AUTHENTICATOR_DEVICE_BOUND_REQUIRED", False),
        "resets": list(DeviceResetRequest.objects.filter(user=request.user).values("id", "status", "reason", "review_note")[:10])})

@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([UserAuthRate])
def register_options(request):
    if not request.user.check_password(str(request.data.get("password", ""))):
        raise AuthenticationFailed("Joriy parolni kiriting.")
    return Response(challenge_options(request, request.user, "register"))

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthRate, UserAuthRate])
def complete_ceremony(request):
    try:
        with transaction.atomic():
            obj = AuthChallenge.objects.select_for_update().select_related("user").get(pk=request.data.get("challenge_id"))
            if obj.consumed_at or obj.expires_at <= timezone.now() or not obj.user.is_active or obj.context.get("sv") != session_version(obj.user):
                raise serializers.ValidationError("Tasdiqlash muddati tugagan. Kirishni qayta boshlang.")
            origin, _ = origin_context(request)
            if origin != obj.origin:
                raise PermissionDenied("Tasdiqlash manzili mos emas.")
            # Consumed even on failed verification; replay is rejected.
            obj.consumed_at = timezone.now()
            obj.save(update_fields=["consumed_at"])
    except (AuthChallenge.DoesNotExist, ValueError, TypeError):
        raise serializers.ValidationError("Tasdiqlash so‘rovi topilmadi.")
    credential_json = request.data.get("credential", {})
    try:
        with transaction.atomic():
            SecurityState.objects.get_or_create(user=obj.user)
            state = SecurityState.objects.select_for_update().get(user=obj.user)
            if obj.context.get("sv") != state.session_version:
                raise ValueError("revoked")
            if obj.purpose == "register":
                if RegisteredAuthenticator.objects.filter(user=obj.user, revoked_at__isnull=True).exists():
                    raise ValueError("already registered")
                checked = verify_registration_response(credential=credential_json, expected_challenge=bytes(obj.challenge),
                    expected_rp_id=obj.rp_id, expected_origin=obj.origin, require_user_verification=True)
                backup = checked.credential_device_type.value == "multi_device"
                if backup and getattr(settings, "AUTHENTICATOR_DEVICE_BOUND_REQUIRED", False):
                    raise ValueError("device-bound required")
                RegisteredAuthenticator.objects.create(user=obj.user, name=str(request.data.get("name", "Shaxsiy autentifikator"))[:100],
                    mode="webauthn", credential_id=bytes_to_base64url(checked.credential_id), public_key=checked.credential_public_key,
                    rp_id=obj.rp_id, sign_count=checked.sign_count, backup_eligible=backup, backed_up=checked.credential_backed_up)
                state.device_required = True
                state.session_version += 1
                state.save()
                audit(obj.user, "authenticator.registered")
            else:
                credential = RegisteredAuthenticator.objects.select_for_update().get(user=obj.user, revoked_at__isnull=True,
                    credential_id=credential_json.get("id"), rp_id=obj.rp_id)
                checked = verify_authentication_response(credential=credential_json, expected_challenge=bytes(obj.challenge),
                    expected_rp_id=obj.rp_id, expected_origin=obj.origin, credential_public_key=bytes(credential.public_key),
                    credential_current_sign_count=credential.sign_count, require_user_verification=True)
                credential.sign_count, credential.last_used_at, credential.backed_up = checked.new_sign_count, timezone.now(), checked.credential_backed_up
                credential.save()
                audit(obj.user, "authenticator.verified")
    except Exception:
        audit(obj.user, "authenticator.failed")
        raise serializers.ValidationError("Autentifikator tasdiqlanmadi. Qayta kiring; qat’iy siyosatda sinxron passkey qabul qilinmaydi.")
    from main_video.serializers import MyTokenObtainPairSerializer
    token = MyTokenObtainPairSerializer.get_token(obj.user)
    from .media_access import media_cookie
    tokens = {"access": str(token.access_token), "refresh": str(token), "role": obj.user.role}
    return media_cookie(Response(tokens), tokens)

@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthRate, UserAuthRate])
def device_resets(request):
    if request.method == "GET":
        if not request.user.is_authenticated or not is_admin(request.user):
            raise PermissionDenied()
        return Response(list(DeviceResetRequest.objects.filter(status="pending").values("id", "user_id", "user__username", "reason", "created_at")[:100]))
    user = request.user if request.user.is_authenticated else authenticate(request=request, hemis_id=request.data.get("hemis_id"), password=request.data.get("password"))
    if not user:
        raise AuthenticationFailed("Hisob ma’lumotlari noto‘g‘ri.")
    reason = str(request.data.get("reason", "")).strip()
    if not 10 <= len(reason) <= 2000:
        raise serializers.ValidationError("Sabab 10–2000 belgidan iborat bo‘lsin.")
    obj, _ = DeviceResetRequest.objects.get_or_create(user=user, status="pending", defaults={"reason": reason})
    audit(user, "device_reset.requested", obj)
    return Response({"id": obj.pk, "status": obj.status}, status=201)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def review_device_reset(request, pk):
    if not is_admin(request.user):
        raise PermissionDenied()
    decision = request.data.get("decision")
    if decision not in ("approved", "denied") or len(str(request.data.get("note", "")).strip()) < 5:
        raise serializers.ValidationError("Qaror va tekshirish izohini kiriting.")
    with transaction.atomic():
        obj = get_object_or_404(DeviceResetRequest.objects.select_for_update(), pk=pk, status="pending")
        if decision == "approved":
            RegisteredAuthenticator.objects.filter(user=obj.user, revoked_at__isnull=True).update(revoked_at=timezone.now())
            state, _ = SecurityState.objects.get_or_create(user=obj.user)
            state.session_version += 1
            state.save()
            AuthChallenge.objects.filter(user=obj.user, consumed_at__isnull=True).update(consumed_at=timezone.now())
        obj.status, obj.reviewed_by, obj.review_note, obj.reviewed_at = decision, request.user, str(request.data["note"])[:2000], timezone.now()
        obj.save()
        audit(request.user, "device_reset." + decision, obj)
    return Response({"status": obj.status})
