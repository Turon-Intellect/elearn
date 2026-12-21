# live_quiz/urls.py
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import LiveQuizQuestionViewSet, LiveQuizViewSet

router = DefaultRouter()
router.register(r"live-quizzes", LiveQuizViewSet, basename="live-quiz")
router.register(r"live-quiz-questions", LiveQuizQuestionViewSet, basename="live-quiz-question")

urlpatterns = [
    path("", include(router.urls)),
]