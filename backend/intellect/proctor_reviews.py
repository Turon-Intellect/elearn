import uuid
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.http import FileResponse
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.generics import get_object_or_404
from .access import is_admin
from .audit import audit, sanitize_metadata
from .models import AuditLog, ExamSession, ProctoringEvent, ProctorReviewDecision, ProctorEvidence, ProctorEventReceipt
from .planning import IntellectPagination
from .proctoring import reviewer_exams, exam_context, EVENT_LABELS, DECISION_LABELS, SOURCE_LABELS, LIMITATIONS, INCIDENTS, synchronize_score_policy
from .proctor_camera import purge_expired_evidence, purge_evidence

class ReviewerRole(BasePermission):
    def has_permission(self, request, view):
        return is_admin(request.user) or getattr(request.user, "role", None) == "teacher"

class DecisionSerializer(serializers.ModelSerializer):
    decision_label = serializers.SerializerMethodField()
    class Meta:
        model = ProctorReviewDecision
        fields = ("id", "decision", "decision_label", "previous_decision", "note", "reviewer", "reviewer_name", "created_at", "policy_applied")
        read_only_fields = fields
    def get_decision_label(self, obj):
        return DECISION_LABELS.get(obj.decision, obj.decision)

class EventSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    context = serializers.SerializerMethodField()
    event_label = serializers.SerializerMethodField()
    source_label = serializers.SerializerMethodField()
    decision_label = serializers.SerializerMethodField()
    reviewer_name = serializers.SerializerMethodField()
    evidence = serializers.SerializerMethodField()
    model_result = serializers.SerializerMethodField()
    decision_history = DecisionSerializer(source="decisions", many=True, read_only=True)
    class Meta:
        model = ProctoringEvent
        fields = ("id", "event_id", "exam", "user", "user_name", "context", "event_type", "event_label", "source", "source_label", "occurred_at", "received_at", "last_received_at", "occurrences", "details", "review_status", "decision_label", "review_note", "reviewer", "reviewer_name", "reviewed_at", "review_version", "evidence", "model_result", "decision_history")
        read_only_fields = fields
    def get_context(self, obj):
        cache = self.context.setdefault("exam_context_cache", {})
        if obj.exam_id not in cache:
            cache[obj.exam_id] = exam_context(obj.exam)
        return cache[obj.exam_id]
    def get_user_name(self, obj):
        return self.get_context(obj)["user_name"]
    def get_event_label(self, obj):
        return EVENT_LABELS.get(obj.event_type, obj.event_type)
    def get_source_label(self, obj):
        return SOURCE_LABELS.get(obj.source, obj.source)
    def get_decision_label(self, obj):
        return DECISION_LABELS.get(obj.review_status, obj.review_status)
    def get_reviewer_name(self, obj):
        return obj.reviewer.get_full_name().strip() or obj.reviewer.username if obj.reviewer else None
    def get_evidence(self, obj):
        evidence = getattr(obj, "evidence", None)
        available = bool(obj.source == "camera" and evidence and evidence.image and not evidence.purged_at and evidence.expires_at > timezone.now())
        if obj.source == "browser":
            description = "Brauzer xabari. Skrinshot mavjud emas; mustaqil tasdiqlangan qoidabuzarlik emas."
        elif obj.source == "simulation":
            description = "Demo simulyatsiya. Haqiqiy kuzatuv yoki tasdiqlangan dalil emas."
        elif obj.source == "camera":
            description = "Brauzerdan kelgan kadrda lokal model yuzlarni sanagan. Bu shaxs yoki jonlilik tasdig‘i emas."
        else:
            description = "Serverda qayd etilgan amal; izoh va kontekst bilan tekshiriladi."
        request = self.context.get("request")
        path = evidence.image.url if available else None
        return {"kind": obj.source, "description": description, "image_available": available,
            "url": request.build_absolute_uri(path) if path and request else path,
            "expires_at": evidence.expires_at if evidence else None,
            "purged_at": evidence.purged_at if evidence else None,
            "purge_reason": evidence.purge_reason if evidence else None}
    def get_model_result(self, obj):
        if obj.source != "camera":
            return None
        return {key: obj.details.get(key) for key in ("face_count", "confidence", "face_confidences", "model_version", "model_sha256", "frame_sha256", "detection_threshold")}

class ProctorEventViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = (IsAuthenticated, ReviewerRole)
    serializer_class = EventSerializer
    pagination_class = IntellectPagination
    lookup_value_regex = r"\d+"
    def get_queryset(self):
        purge_expired_evidence(limit=20)
        qs = ProctoringEvent.objects.filter(exam__in=reviewer_exams(self.request.user), duplicate_of=None).select_related("user__group", "exam__user__group", "exam__course", "reviewer", "evidence").prefetch_related("decisions")
        params = self.request.query_params
        for key, field in (("exam", "exam_id"), ("source", "source"), ("decision", "review_status"), ("event_type", "event_type"), ("course", "exam__course_id"), ("group", "exam__user__group_id")):
            if params.get(key):
                if key == "exam":
                    try: uuid.UUID(params[key])
                    except ValueError: raise ValidationError({"exam": "Sessiya UUID noto‘g‘ri."})
                if key in ("course", "group") and not params[key].isdigit():
                    raise ValidationError({key: "Butun son kiriting."})
                qs = qs.filter(**{field: params[key]})
        if params.get("signal") == "1":
            qs = qs.filter(event_type__in=INCIDENTS)
        search = params.get("search", "")[:120]
        if search:
            qs = qs.filter(Q(user__first_name__icontains=search) | Q(user__last_name__icontains=search) | Q(user__username__icontains=search) | Q(exam__context_snapshot__test_name__icontains=search))
        return qs.order_by("received_at", "id") if params.get("ordering") == "time" else qs.order_by("-received_at", "-id")

    def retrieve(self, request, *args, **kwargs):
        obj = self.get_object()
        data = self.get_serializer(obj).data
        data["limitations"] = LIMITATIONS
        data["timeline_url"] = f"/api/intellect/proctor-events/?exam={obj.exam_id}&ordering=time"
        receipts = ProctorEventReceipt.objects.filter(Q(event=obj) | Q(event__duplicate_of=obj)).order_by("received_at", "id")
        data["delivery_count"] = receipts.count()
        data["delivery_receipts"] = list(receipts.values("client_event_id", "received_at")[:100])
        return Response(data)

    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        base = self.get_object()
        class ReviewForm(serializers.Serializer):
            review_status = serializers.ChoiceField(choices=["confirmed", "not_confirmed", "needs_attention", "cleared"])
            review_note = serializers.CharField(min_length=10, max_length=5000, trim_whitespace=True)
            expected_version = serializers.IntegerField(min_value=0, required=False)
            request_id = serializers.UUIDField(required=False)
            apply_strict_policy = serializers.BooleanField(default=False)
        form = ReviewForm(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        decision = "not_confirmed" if data["review_status"] == "cleared" else data["review_status"]
        if decision == "confirmed" and base.event_type not in INCIDENTS:
            raise ValidationError("Bu axborot qaydi; uni qoidabuzarlik deb tasdiqlash mumkin emas.")
        with transaction.atomic():
            exam = ExamSession.objects.select_for_update().get(pk=base.exam_id)
            obj = ProctoringEvent.objects.select_for_update().get(pk=base.pk)
            request_id = data.get("request_id", uuid.uuid4())
            previous_request = ProctorReviewDecision.objects.filter(request_id=request_id).first()
            if previous_request:
                if previous_request.event_id != obj.pk or previous_request.decision != decision or previous_request.note != data["review_note"]:
                    raise ValidationError("Qaror identifikatori boshqa so‘rovda ishlatilgan.")
                return Response(self.get_serializer(obj).data)
            if data.get("expected_version", obj.review_version) != obj.review_version:
                return Response({"detail": "Qaror boshqa tekshiruvchi tomonidan yangilandi. Sahifani yangilang."}, status=409)
            if decision == "confirmed" and exam.policy.get("strict") and obj.source != "simulation" and not data["apply_strict_policy"]:
                raise ValidationError("Strict rejimda tasdiqlash 0 ballga olib kelishini alohida tasdiqlang.")
            previous = obj.review_status
            obj.review_status, obj.review_note, obj.reviewer, obj.reviewed_at = decision, data["review_note"], request.user, timezone.now()
            obj.review_version += 1
            obj.save(update_fields=["review_status", "review_note", "reviewer", "reviewed_at", "review_version"])
            history = ProctorReviewDecision.objects.create(event=obj, request_id=request_id, decision=decision, previous_decision=previous,
                note=obj.review_note, reviewer=request.user, reviewer_name=request.user.get_full_name().strip() or request.user.username)
            history.policy_applied = synchronize_score_policy(exam, request.user)
            history.save(update_fields=["policy_applied"])
            audit(request.user, "proctor.decision", obj, previous=previous, decision=decision, history_id=history.pk, exam_id=str(exam.pk), policy_applied=history.policy_applied)
        obj = self.get_queryset().get(pk=obj.pk)
        return Response(self.get_serializer(obj).data)

class ProctorSessionViewSet(viewsets.GenericViewSet):
    permission_classes = (IsAuthenticated, ReviewerRole)
    pagination_class = IntellectPagination
    lookup_value_regex = r"[0-9a-fA-F-]{36}"
    def get_queryset(self):
        qs = reviewer_exams(self.request.user).filter(events__isnull=False).distinct()
        for key, field in (("course", "course_id"), ("group", "user__group_id"), ("status", "status")):
            value = self.request.query_params.get(key)
            if value:
                if key != "status" and not value.isdigit(): raise ValidationError({key: "Butun son kiriting."})
                qs = qs.filter(**{field: value})
        for key, field in (("source", "events__source"), ("decision", "events__review_status")):
            if self.request.query_params.get(key):
                qs = qs.filter(**{field: self.request.query_params[key]}, events__duplicate_of=None)
        search = self.request.query_params.get("search", "")[:120]
        if search:
            qs = qs.filter(Q(user__first_name__icontains=search) | Q(user__last_name__icontains=search) | Q(user__username__icontains=search) | Q(context_snapshot__test_name__icontains=search))
        return qs.order_by("-started_at")
    def payload(self, obj):
        events = obj.events.filter(duplicate_of=None)
        counts = events.aggregate(total=Count("id"), occurrences=Sum("occurrences"), pending=Count("id", filter=Q(review_status="pending")), confirmed=Count("id", filter=Q(review_status="confirmed")), camera=Count("id", filter=Q(source="camera")), browser=Count("id", filter=Q(source="browser")))
        return {"id": str(obj.pk), **exam_context(obj), "counts": counts, "result": obj.result, "termination_reason": obj.termination_reason,
            "limitations": LIMITATIONS, "policy": obj.policy}
    def list(self, request):
        purge_expired_evidence(limit=20)
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response([self.payload(obj) for obj in page])
    def retrieve(self, request, pk=None):
        purge_expired_evidence(limit=20)
        return Response(self.payload(self.get_object()))

@api_view(["GET", "HEAD"])
@permission_classes([IsAuthenticated, ReviewerRole])
def evidence_file(request, evidence_id):
    item = get_object_or_404(ProctorEvidence.objects.select_related("event__exam"), pk=evidence_id, event__source="camera", event__exam__in=reviewer_exams(request.user))
    if item.purged_at or item.expires_at <= timezone.now():
        if not item.purged_at:
            purge_evidence(item, "retention_expired")
        return Response({"detail": "Kadrning saqlash muddati tugagan yoki rozilik qaytarib olingan."}, status=410)
    if not item.image or not item.image.storage.exists(item.image.name):
        return Response({"detail": "Kadr fayli mavjud emas."}, status=404)
    audit(request.user, "proctor.evidence_viewed", item, event_id=item.event_id)
    response = FileResponse(item.image.open("rb"), content_type="image/jpeg")
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response

class AuditSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    metadata = serializers.SerializerMethodField()
    class Meta:
        model = AuditLog
        fields = ("id", "actor", "actor_name", "action", "object_type", "object_id", "metadata", "created_at")
        read_only_fields = fields
    def get_actor_name(self, obj):
        return obj.actor.get_full_name().strip() or obj.actor.username if obj.actor else "Tizim"
    def get_metadata(self, obj):
        return sanitize_metadata(obj.metadata)

class AuditViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditSerializer
    pagination_class = IntellectPagination
    permission_classes = (IsAuthenticated,)
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not is_admin(request.user): raise PermissionDenied("Audit jurnali administrator uchun.")
    def get_queryset(self):
        qs = AuditLog.objects.select_related("actor").order_by("-created_at", "-id")
        for key in ("action", "object_type", "object_id"):
            if self.request.query_params.get(key): qs = qs.filter(**{key: self.request.query_params[key][:100]})
        return qs
