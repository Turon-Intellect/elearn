from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

def version(user):
    from .models import SecurityState
    return SecurityState.objects.filter(user=user).values_list("session_version", flat=True).first() or 0

class VersionedJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if validated_token.get("sv", 0) != version(user):
            raise AuthenticationFailed("Sessiya bekor qilingan. Qayta kiring.")
        return user

class VersionedRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        from main_video.models import Users
        token = RefreshToken(attrs["refresh"])
        user = Users.objects.filter(pk=token["user_id"], is_active=True).first()
        if not user or token.get("sv", 0) != version(user):
            raise AuthenticationFailed("Sessiya bekor qilingan. Qayta kiring.")
        return super().validate(attrs)
