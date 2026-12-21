from django.db import transaction
from rest_framework import serializers

from main_video.models import Category, Users

from .models import LiveQuiz, LiveQuizChoice, LiveQuizQuestion


def _validate_live_quiz_choices(value):
    if len(value) < 2:
        raise serializers.ValidationError("Kamida 2 ta variant bo'lishi kerak.")
    correct_count = sum(1 for item in value if item.get("is_correct"))
    if correct_count != 1:
        raise serializers.ValidationError("Aynan bitta to'g'ri javob bo'lishi kerak.")
    return value


class LiveQuizSubjectSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source="title", read_only=True)

    class Meta:
        model = Category
        fields = ["id", "title", "subject_name"]


class LiveQuizTeacherSerializer(serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = ["id", "hemis_id", "first_name", "last_name", "role"]


class LiveQuizChoiceReadSerializer(serializers.ModelSerializer):
    class Meta:
        model = LiveQuizChoice
        fields = ["id", "text", "order", "is_correct"]


class LiveQuizChoiceWriteSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = LiveQuizChoice
        fields = ["id", "text", "order", "is_correct"]


class LiveQuizQuestionReadSerializer(serializers.ModelSerializer):
    choices = LiveQuizChoiceReadSerializer(many=True, read_only=True)

    class Meta:
        model = LiveQuizQuestion
        fields = [
            "id",
            "live_quiz",
            "text",
            "order",
            "time_limit_seconds",
            "image",
            "max_score",
            "choices",
            "created_at",
            "updated_at",
        ]


class LiveQuizQuestionWriteSerializer(serializers.ModelSerializer):
    choices = LiveQuizChoiceWriteSerializer(many=True)

    class Meta:
        model = LiveQuizQuestion
        fields = [
            "id",
            "live_quiz",
            "text",
            "order",
            "time_limit_seconds",
            "image",
            "choices",
        ]

    def validate_choices(self, value):
        return _validate_live_quiz_choices(value)

    @transaction.atomic
    def create(self, validated_data):
        choices_data = validated_data.pop("choices")
        question = super().create(validated_data)
        for order, choice_data in enumerate(choices_data, start=1):
            choice_data.setdefault("order", order)
            LiveQuizChoice.objects.create(question=question, **choice_data)
        question.normalize_choice_orders()
        question.live_quiz.normalize_question_orders()
        return question

    @transaction.atomic
    def update(self, instance, validated_data):
        choices_data = validated_data.pop("choices", None)
        question = super().update(instance, validated_data)

        if choices_data is not None:
            question.choices.all().delete()
            for order, choice_data in enumerate(choices_data, start=1):
                choice_data.setdefault("order", order)
                LiveQuizChoice.objects.create(question=question, **choice_data)
            question.normalize_choice_orders()
        return question


class LiveQuizNestedChoiceWriteSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = LiveQuizChoice
        fields = ["id", "text", "is_correct"]


class LiveQuizNestedQuestionWriteSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    choices = LiveQuizNestedChoiceWriteSerializer(many=True)

    class Meta:
        model = LiveQuizQuestion
        fields = ["id", "text", "time_limit_seconds", "image", "choices"]

    def validate_choices(self, value):
        return _validate_live_quiz_choices(value)


class LiveQuizReadSerializer(serializers.ModelSerializer):
    category = LiveQuizSubjectSerializer(read_only=True)
    teacher = LiveQuizTeacherSerializer(read_only=True)
    subject_name = serializers.CharField(source="category.title", read_only=True)
    questions = LiveQuizQuestionReadSerializer(many=True, read_only=True)
    questions_count = serializers.SerializerMethodField()

    class Meta:
        model = LiveQuiz
        fields = [
            "id",
            "title",
            "description",
            "category",
            "subject_name",
            "teacher",
            "is_active",
            "launches_count",
            "questions_count",
            "questions",
            "created_at",
            "updated_at",
        ]

    def get_questions_count(self, obj):
        if hasattr(obj, "_prefetched_objects_cache") and "questions" in obj._prefetched_objects_cache:
            return len(obj._prefetched_objects_cache["questions"])
        return obj.questions.count()


class LiveQuizWriteSerializer(serializers.ModelSerializer):
    teacher = serializers.PrimaryKeyRelatedField(
        queryset=Users.objects.filter(role="teacher"),
        required=False,
        allow_null=False,
    )
    questions = LiveQuizNestedQuestionWriteSerializer(many=True, required=False)

    class Meta:
        model = LiveQuiz
        fields = ["id", "title", "description", "category", "teacher", "is_active", "questions"]

    @staticmethod
    def _sync_questions(quiz, questions_data):
        if questions_data is None:
            return

        existing_questions = {question.id: question for question in quiz.questions.all()}
        synced_question_ids = []

        for question_order, question_data in enumerate(questions_data, start=1):
            question_id = question_data.pop("id", None)
            choices_data = question_data.pop("choices")

            if question_id and question_id in existing_questions:
                question = existing_questions[question_id]
                for field, value in question_data.items():
                    setattr(question, field, value)
                question.order = question_order
                question.save()
            else:
                question = LiveQuizQuestion.objects.create(
                    live_quiz=quiz,
                    order=question_order,
                    **question_data,
                )

            question.choices.all().delete()
            for choice_order, choice_data in enumerate(choices_data, start=1):
                LiveQuizChoice.objects.create(
                    question=question,
                    order=choice_order,
                    **choice_data,
                )
            question.normalize_choice_orders()
            synced_question_ids.append(question.id)

        quiz.questions.exclude(id__in=synced_question_ids).delete()
        quiz.normalize_question_orders()

    @transaction.atomic
    def create(self, validated_data):
        questions_data = validated_data.pop("questions", None)
        quiz = super().create(validated_data)
        self._sync_questions(quiz, questions_data)
        return quiz

    @transaction.atomic
    def update(self, instance, validated_data):
        questions_data = validated_data.pop("questions", None)
        quiz = super().update(instance, validated_data)
        self._sync_questions(quiz, questions_data)
        return quiz


class LiveQuizCodeSerializer(serializers.Serializer):
    code = serializers.RegexField(r"^\d{6}$")


class LiveQuizJoinSerializer(LiveQuizCodeSerializer):
    display_name = serializers.CharField(required=False, allow_blank=True, max_length=120)


class LiveQuizAnswerSerializer(LiveQuizCodeSerializer):
    choice_id = serializers.IntegerField(min_value=1)
