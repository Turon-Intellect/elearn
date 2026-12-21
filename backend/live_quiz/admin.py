import nested_admin
from django import forms
from django.contrib import admin
from nested_admin.formsets import NestedInlineFormSet
from core.admin_files import AdminFileMixin

from .models import LiveQuiz, LiveQuizChoice, LiveQuizQuestion


class LiveQuizChoiceInlineFormSet(NestedInlineFormSet):
    def clean(self):
        super().clean()
        active_forms = []
        correct_count = 0

        for form in self.forms:
            if not hasattr(form, "cleaned_data"):
                continue
            if form.cleaned_data.get("DELETE"):
                continue
            text = str(form.cleaned_data.get("text") or "").strip()
            if not text:
                continue
            active_forms.append(form)
            if form.cleaned_data.get("is_correct"):
                correct_count += 1

        if not active_forms:
            return
        if len(active_forms) < 2:
            raise forms.ValidationError("Kamida 2 ta variant bo'lishi kerak.")
        if correct_count != 1:
            raise forms.ValidationError("Aynan 1 ta to'g'ri javob bo'lishi kerak.")


class LiveQuizChoiceInline(nested_admin.NestedTabularInline):
    model = LiveQuizChoice
    formset = LiveQuizChoiceInlineFormSet
    extra = 2
    min_num = 2
    validate_min = True
    fields = ("text", "is_correct")
    exclude = ("order",)
    verbose_name = "Variant"
    verbose_name_plural = "Variantlar"


class LiveQuizQuestionInline(AdminFileMixin, nested_admin.NestedStackedInline):
    model = LiveQuizQuestion
    extra = 1
    fields = ("text", "time_limit_seconds", "image")
    exclude = ("order",)
    inlines = [LiveQuizChoiceInline]
    verbose_name = "Savol"
    verbose_name_plural = "Savollar"


@admin.register(LiveQuiz)
class LiveQuizAdmin(AdminFileMixin, nested_admin.NestedModelAdmin):
    list_display = ("id", "title", "teacher", "category", "is_active", "launches_count", "created_at")
    list_filter = ("is_active", "category")
    search_fields = ("title", "teacher__first_name", "teacher__last_name", "teacher__hemis_id", "category__title")
    autocomplete_fields = ("teacher", "category")
    inlines = [LiveQuizQuestionInline]
    readonly_fields = ("launches_count", "created_at", "updated_at")
    fields = ("title", "description", "category", "teacher", "is_active", "launches_count", "created_at", "updated_at")

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        quiz = form.instance
        quiz.normalize_question_orders()
        for question in quiz.questions.all().order_by("order", "id"):
            question.normalize_choice_orders()
