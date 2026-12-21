from django.core.cache import cache
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed

class SingleSessionJWTAuthentication(JWTAuthentication):
    """
    Bitta foydalanuvchi faqat bitta qurilma yoki brauzerdan kirishini ta'minlovchi autentifikatsiya klassi.
    Yangi joydan login qilinganda eski tokenlar yaroqsiz holga keladi va sessiya yopiladi.
    """
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None

        user, token = result
        
        token_session_id = token.get("session_id")
        valid_session_id = cache.get(f"user_session_{user.id}")
        
        if valid_session_id and valid_session_id != token_session_id:
            raise AuthenticationFailed(
                "Sizning hisobingizdan boshqa qurilma yoki brauzerdan kirildi. Joriy sessiya yopildi."
            )
        
        return user, token
