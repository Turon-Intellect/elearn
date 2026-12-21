from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Max, Q

from main_video.models import Category


class LiveQuiz(models.Model):
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="live_quizzes",
        related_query_name="live_quiz",
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="live_quizzes",
        related_query_name="live_quiz",
        limit_choices_to={"role": "teacher"},
    )
    is_active = models.BooleanField(default=True)
    launches_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["teacher", "created_at"]),
            models.Index(fields=["category", "created_at"]),
            models.Index(fields=["is_active", "created_at"]),
        ]

    def __str__(self):
        return f"{self.title} [{self.category.title}]"

    @property
    def subject_name(self):
        return self.category.title

    def normalize_question_orders(self):
        updates = []
        for index, question in enumerate(self.questions.order_by("order", "id"), start=1):
            if question.order != index:
                question.order = index
                updates.append(question)
        if updates:
            LiveQuizQuestion.objects.bulk_update(updates, ["order"], batch_size=200)


class LiveQuizQuestion(models.Model):
    MAX_SCORE = 1000

    live_quiz = models.ForeignKey(
        LiveQuiz,
        on_delete=models.CASCADE,
        related_name="questions",
        related_query_name="question",
    )
    text = models.TextField()
    order = models.PositiveIntegerField(null=True, blank=True)
    time_limit_seconds = models.PositiveSmallIntegerField(
        default=20,
        validators=[MinValueValidator(5), MaxValueValidator(300)],
    )
    image = models.ImageField(upload_to="live_quiz/questions/", null=True, blank=True)
    max_score = models.PositiveIntegerField(default=MAX_SCORE, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["live_quiz", "order"],
                condition=Q(order__isnull=False),
                name="uniq_live_quiz_question_order",
            )
        ]

    def save(self, *args, **kwargs):
        if self.order is None:
            last_order = self.live_quiz.questions.aggregate(max_order=Max("order"))["max_order"]
            self.order = (last_order or 0) + 1
        self.max_score = self.MAX_SCORE
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Q{self.order} - quiz={self.live_quiz_id}"

    def normalize_choice_orders(self):
        updates = []
        for index, choice in enumerate(self.choices.order_by("order", "id"), start=1):
            if choice.order != index:
                choice.order = index
                updates.append(choice)
        if updates:
            LiveQuizChoice.objects.bulk_update(updates, ["order"], batch_size=200)


class LiveQuizChoice(models.Model):
    question = models.ForeignKey(
        LiveQuizQuestion,
        on_delete=models.CASCADE,
        related_name="choices",
        related_query_name="choice",
    )
    text = models.CharField(max_length=500)
    order = models.PositiveIntegerField(null=True, blank=True)
    is_correct = models.BooleanField(default=False)

    class Meta:
        ordering = ["order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["question", "order"],
                condition=Q(order__isnull=False),
                name="uniq_live_quiz_choice_order",
            ),
            models.UniqueConstraint(
                fields=["question"],
                condition=Q(is_correct=True),
                name="uniq_live_quiz_correct_choice",
            ),
        ]

    def save(self, *args, **kwargs):
        if self.order is None:
            last_order = self.question.choices.aggregate(max_order=Max("order"))["max_order"]
            self.order = (last_order or 0) + 1
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Choice {self.order} - question={self.question_id}"


class LiveQuizGlobalStat(models.Model):
    singleton_key = models.CharField(max_length=32, unique=True, default="global")
    total_quizzes_created = models.PositiveIntegerField(default=0)
    total_sessions_launched = models.PositiveIntegerField(default=0)
    total_participant_joins = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return "Live Quiz Global Stats"


class LiveQuizTeacherStat(models.Model):
    teacher = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="live_quiz_stat",
        related_query_name="live_quiz_stat",
        limit_choices_to={"role": "teacher"},
    )
    quizzes_created = models.PositiveIntegerField(default=0)
    sessions_launched = models.PositiveIntegerField(default=0)
    participant_joins = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-sessions_launched", "-participant_joins", "-quizzes_created", "-teacher_id"]

    def __str__(self):
        return f"Live Quiz Teacher Stats #{self.teacher_id}"


class LiveQuizCategoryStat(models.Model):
    category = models.OneToOneField(
        Category,
        on_delete=models.CASCADE,
        related_name="live_quiz_stat",
        related_query_name="live_quiz_stat",
    )
    quizzes_created = models.PositiveIntegerField(default=0)
    sessions_launched = models.PositiveIntegerField(default=0)
    participant_joins = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-sessions_launched", "-participant_joins", "-quizzes_created", "-category_id"]

    def __str__(self):
        return f"Live Quiz Category Stats #{self.category_id}"
	

