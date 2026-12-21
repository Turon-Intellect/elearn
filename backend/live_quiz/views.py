from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from main_video.models import Category
from main_video.face_verification import build_face_verification_status
from main_video.exam_face_access import consume_test_face_entry, assert_test_face_session
from django.db import transaction
from main_video.permissions import IsTeacherOrAdmin

from .models import LiveQuiz, LiveQuizQuestion
from .serializers import (
    LiveQuizAnswerSerializer,
    LiveQuizCodeSerializer,
    LiveQuizJoinSerializer,
    LiveQuizQuestionReadSerializer,
    LiveQuizQuestionWriteSerializer,
    LiveQuizReadSerializer,
    LiveQuizSubjectSerializer,
    LiveQuizWriteSerializer,
)
from .services.session_store import (
    LiveQuizStateError,
    active_sessions_count,
    advance_live_quiz_session,
    answer_live_quiz_question,
    build_session_payload,
    emit_live_quiz_stats_update,
    find_live_quiz_session,
    join_live_quiz_session,
    prepare_live_quiz_session,
    start_live_quiz_session,
)
from .services.stats import build_stats_snapshot, record_quiz_created


def _authenticated_request_user(view):
    if getattr(view, "swagger_fake_view", False):
        return None

    request = getattr(view, "request", None)
    user = getattr(request, "user", None)
    if not getattr(user, "is_authenticated", False):
        return None
    return user


def _live_quiz_face_block_response(request, quiz_id, detail=None):
    face_status = build_face_verification_status(request.user, "live_quiz", quiz_id)
    if not face_status["requires_face_verification"] or face_status["is_face_verified"]:
        return None

    return Response(
        {
            "detail": detail or "Live testga kirishdan oldin FaceID tasdiqlash kerak.",
            "resource_type": "live_quiz",
            "resource_id": int(quiz_id),
            "requires_face_verification": face_status["requires_face_verification"],
            "is_face_verified": face_status["is_face_verified"],
            "face_verification_expires_at": face_status["verified_until"],
            "temporarily_blocked": face_status.get("is_temporarily_blocked", False),
            "face_verification_blocked_until": face_status.get("blocked_until"),
            "daily_failure_count": face_status.get("daily_failure_count", 0),
            "remaining_attempts": face_status.get("remaining_attempts"),
        },
        status=status.HTTP_403_FORBIDDEN,
    )


class LiveQuizViewSet(viewsets.ModelViewSet):
    queryset = LiveQuiz.objects.select_related("category", "teacher").prefetch_related("questions__choices")
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["category", "teacher", "is_active"]
    search_fields = ["title", "description", "category__title", "teacher__first_name", "teacher__last_name", "teacher__hemis_id"]
    ordering_fields = ["created_at", "title", "launches_count"]
    ordering = ["-created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = _authenticated_request_user(self)
        if not user:
            return qs.none()
        if user.role == "admin":
            return qs
        if user.role == "teacher":
            return qs.filter(teacher=user)
        return qs.filter(is_active=True).none()

    def get_permissions(self):
        if self.action in {"create", "update", "partial_update", "destroy", "prepare", "start", "advance"}:
            return [IsAuthenticated(), IsTeacherOrAdmin()]
        if self.action in {"subjects", "stats", "find_game", "join", "answer", "session_state"}:
            return [IsAuthenticated()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return LiveQuizWriteSerializer
        return LiveQuizReadSerializer

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "teacher":
            quiz = serializer.save(teacher=user)
        else:
            teacher = serializer.validated_data.get("teacher")
            if not teacher:
                raise ValidationError({"teacher": "Admin create qilganda teacher maydoni majburiy."})
            quiz = serializer.save()

        record_quiz_created(quiz)
        emit_live_quiz_stats_update()

    def perform_update(self, serializer):
        quiz = self.get_object()
        user = self.request.user
        if user.role == "teacher" and quiz.teacher_id != user.id:
            raise PermissionDenied("Faqat o'z live quiz'ingizni o'zgartira olasiz.")
        if user.role == "teacher" and "teacher" in serializer.validated_data:
            serializer.validated_data.pop("teacher", None)
        serializer.save()

    @action(detail=False, methods=["get"], url_path="subjects")
    def subjects(self, request):
        subjects = Category.objects.all().order_by("title")
        return Response(LiveQuizSubjectSerializer(subjects, many=True).data)

    @action(detail=False, methods=["get"], url_path="stats")
    def stats(self, request):
        return Response(build_stats_snapshot(active_sessions=active_sessions_count()))

    @action(detail=False, methods=["get"], url_path="find-game")
    def find_game(self, request):
        serializer = LiveQuizCodeSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        try:
            session = find_live_quiz_session(serializer.validated_data["code"])
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        payload = build_session_payload(session, viewer_id=request.user.id)
        payload["current_question"] = None
        payload["question_summary"] = None
        return Response(payload)

    @action(detail=False, methods=["get"], url_path="session-state")
    def session_state(self, request):
        serializer = LiveQuizCodeSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        try:
            session = find_live_quiz_session(serializer.validated_data["code"])
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        is_teacher_view = request.user.role == "admin" or request.user.id == session["teacher_id"]
        if not is_teacher_view:
            assert_test_face_session(request.user, "live_quiz", session["quiz_id"], f"live:{session['code']}")
        return Response(build_session_payload(session, viewer_id=request.user.id, is_teacher_view=is_teacher_view))

    @action(detail=False, methods=["post"], url_path="join")
    @transaction.atomic
    def join(self, request):
        serializer = LiveQuizJoinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            session_preview = find_live_quiz_session(serializer.validated_data["code"])
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        consume_test_face_entry(request.user, "live_quiz", session_preview["quiz_id"], f"live:{session_preview['code']}")

        try:
            session = join_live_quiz_session(
                code=serializer.validated_data["code"],
                user=request.user,
                display_name=serializer.validated_data.get("display_name", ""),
            )
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(build_session_payload(session, viewer_id=request.user.id), status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="answer")
    def answer(self, request):
        serializer = LiveQuizAnswerSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            session_preview = find_live_quiz_session(serializer.validated_data["code"])
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        assert_test_face_session(request.user, "live_quiz", session_preview["quiz_id"], f"live:{session_preview['code']}")

        try:
            result = answer_live_quiz_question(
                code=serializer.validated_data["code"],
                user=request.user,
                choice_id=serializer.validated_data["choice_id"],
            )
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        return Response(
            {
                "is_correct": result["is_correct"],
                "score": result["score"],
                "remaining_time_seconds": result["remaining_time_seconds"],
                "session": build_session_payload(result["session"], viewer_id=request.user.id),
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="prepare")
    def prepare(self, request, pk=None):
        quiz = self.get_object()
        try:
            session = prepare_live_quiz_session(quiz, request.user)
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(build_session_payload(session, viewer_id=request.user.id, is_teacher_view=True), status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="start")
    def start(self, request, pk=None):
        serializer = LiveQuizCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quiz = self.get_object()
        try:
            session = start_live_quiz_session(
                quiz=quiz,
                code=serializer.validated_data["code"],
                actor=request.user,
            )
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(build_session_payload(session, viewer_id=request.user.id, is_teacher_view=True), status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="advance")
    def advance(self, request, pk=None):
        serializer = LiveQuizCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quiz = self.get_object()
        try:
            session = advance_live_quiz_session(
                quiz=quiz,
                code=serializer.validated_data["code"],
                actor=request.user,
            )
        except LiveQuizStateError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)
        return Response(build_session_payload(session, viewer_id=request.user.id, is_teacher_view=True), status=status.HTTP_200_OK)


class LiveQuizQuestionViewSet(viewsets.ModelViewSet):
    queryset = LiveQuizQuestion.objects.select_related("live_quiz", "live_quiz__teacher").prefetch_related("choices")
    permission_classes = [IsAuthenticated, IsTeacherOrAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["live_quiz"]

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return LiveQuizQuestionWriteSerializer
        return LiveQuizQuestionReadSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        user = _authenticated_request_user(self)
        if not user:
            return qs.none()
        if user.role == "admin":
            return qs
        return qs.filter(live_quiz__teacher=user)

    def _assert_manage(self, quiz):
        user = self.request.user
        if user.role == "admin":
            return
        if quiz.teacher_id == user.id:
            return
        raise PermissionDenied("Faqat o'z live quiz'ingiz savollarini boshqara olasiz.")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self._assert_manage(serializer.validated_data["live_quiz"])
        question = serializer.save()
        return Response(LiveQuizQuestionReadSerializer(question).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self._assert_manage(instance.live_quiz)
        question = serializer.save()
        return Response(LiveQuizQuestionReadSerializer(question).data, status=status.HTTP_200_OK)

    def perform_destroy(self, instance):
        quiz = instance.live_quiz
        self._assert_manage(quiz)
        instance.delete()
        quiz.normalize_question_orders()
