from rest_framework import serializers

from .models import ActivityEvent, LivePresence


class ActivityActorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    hemis_id = serializers.CharField()
    first_name = serializers.CharField(allow_blank=True, allow_null=True)
    last_name = serializers.CharField(allow_blank=True, allow_null=True)
    role = serializers.CharField()
    group_id = serializers.IntegerField(allow_null=True)
    group_name = serializers.CharField(allow_null=True)


class ActivityBaseWriteSerializer(serializers.Serializer):
    source = serializers.CharField(required=False, default="frontend")
    client_session_id = serializers.CharField(required=False, allow_blank=True, default="")
    tab_id = serializers.CharField(required=False, allow_blank=True, default="")
    page = serializers.CharField(required=False, allow_blank=True, default="")
    status = serializers.CharField(required=False, allow_blank=True, default="")
    activity_type = serializers.CharField(required=False, allow_blank=True, default="")
    question_ref = serializers.CharField(required=False, allow_blank=True, default="")
    current_second = serializers.IntegerField(required=False, min_value=0)
    watch_percent = serializers.FloatField(required=False, min_value=0, max_value=100)
    score_percent = serializers.FloatField(required=False, min_value=0, max_value=100)
    is_passed = serializers.BooleanField(required=False)
    course_id = serializers.IntegerField(required=False)
    section_id = serializers.IntegerField(required=False)
    video_id = serializers.IntegerField(required=False)
    section_quiz_id = serializers.IntegerField(required=False)
    category_quiz_id = serializers.IntegerField(required=False)
    metadata = serializers.DictField(required=False, default=dict)


class ActivityHeartbeatSerializer(ActivityBaseWriteSerializer):
    pass


class ActivityEventWriteSerializer(ActivityBaseWriteSerializer):
    event_type = serializers.CharField()


class ActivityEventReadSerializer(serializers.ModelSerializer):
    actor = serializers.SerializerMethodField()
    course_title = serializers.CharField(source="course.title", read_only=True)
    section_title = serializers.CharField(source="section.title", read_only=True)
    video_title = serializers.CharField(source="video.title", read_only=True)
    section_quiz_title = serializers.SerializerMethodField()
    category_quiz_title = serializers.CharField(source="category_quiz.title", read_only=True)

    class Meta:
        model = ActivityEvent
        fields = [
            "id",
            "event_type",
            "source",
            "page",
            "status",
            "question_ref",
            "current_second",
            "watch_percent",
            "score_percent",
            "is_passed",
            "metadata",
            "course",
            "course_title",
            "section",
            "section_title",
            "video",
            "video_title",
            "section_quiz",
            "section_quiz_title",
            "category_quiz",
            "category_quiz_title",
            "client_session_id",
            "tab_id",
            "created_at",
            "actor",
        ]

    def get_actor(self, obj):
        user = obj.user
        return {
            "id": user.id,
            "hemis_id": user.hemis_id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "group_id": user.group_id,
            "group_name": user.group.name if user.group else None,
        }

    def get_section_quiz_title(self, obj):
        if not obj.section_quiz or not obj.section_quiz.section:
            return None
        return obj.section_quiz.section.title


class LivePresenceSerializer(serializers.ModelSerializer):
    actor = serializers.SerializerMethodField()
    course_title = serializers.CharField(source="course.title", read_only=True)
    section_title = serializers.CharField(source="section.title", read_only=True)
    video_title = serializers.CharField(source="video.title", read_only=True)
    section_quiz_title = serializers.SerializerMethodField()
    category_quiz_title = serializers.CharField(source="category_quiz.title", read_only=True)

    class Meta:
        model = LivePresence
        fields = [
            "id",
            "actor",
            "activity_type",
            "status",
            "page",
            "question_ref",
            "current_second",
            "watch_percent",
            "score_percent",
            "is_passed",
            "is_online",
            "metadata",
            "client_session_id",
            "tab_id",
            "course",
            "course_title",
            "section",
            "section_title",
            "video",
            "video_title",
            "section_quiz",
            "section_quiz_title",
            "category_quiz",
            "category_quiz_title",
            "connected_at",
            "last_seen_at",
            "closed_at",
        ]

    def get_actor(self, obj):
        user = obj.user
        return {
            "id": user.id,
            "hemis_id": user.hemis_id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "group_id": user.group_id,
            "group_name": user.group.name if user.group else None,
        }

    def get_section_quiz_title(self, obj):
        if not obj.section_quiz or not obj.section_quiz.section:
            return None
        return obj.section_quiz.section.title
