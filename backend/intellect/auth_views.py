from rest_framework_simplejwt.views import TokenRefreshView
from .media_access import media_cookie

class MediaTokenRefreshView(TokenRefreshView):
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        return media_cookie(response, response.data)
