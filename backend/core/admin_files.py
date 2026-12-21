"""Shared admin file controls and cleanup after a successful save."""

from django.apps import apps
from django import forms
from django.conf import settings
from django.contrib.admin.widgets import AdminFileWidget
from django.db import models, router, transaction


class ProjectAdminFileWidget(AdminFileWidget):
    template_name = "admin/widgets/project_file_input.html"

    class Media:
        css = {"all": ("main_video/admin_files.css",)}
        js = ("main_video/admin_files.js",)

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        context["widget"]["clear_checked"] = context["widget"]["attrs"].pop("checked", False)
        return context

    def value_from_datadict(self, data, files, name):
        # Replacing a file takes precedence over a stale Clear checkbox, even
        # when JavaScript is unavailable or the form is restored by the browser.
        if files.get(name):
            self.checked = False
            return files.get(name)
        return super().value_from_datadict(data, files, name)


def file_snapshot(instance, using):
    fields = [field for field in instance._meta.concrete_fields if isinstance(field, models.FileField)]
    if not instance.pk or not fields:
        return {}
    previous = type(instance)._default_manager.using(using).filter(pk=instance.pk).values(
        *[field.name for field in fields]
    ).first()
    return {
        field.name: (field.storage, previous[field.name])
        for field in fields if previous and previous[field.name]
    }


def delete_unreferenced_file(storage, name, using):
    # Several records may point at the same uploaded file. Keep it until its
    # last reference is removed, including references in another model.
    for model in apps.get_models():
        file_fields = [field for field in model._meta.concrete_fields if isinstance(field, models.FileField)]
        if not file_fields:
            continue
        references = models.Q()
        for field in file_fields:
            references |= models.Q(**{field.name: name})
        if model._default_manager.using(using).filter(references).exists():
            return
    storage.delete(name)


def release_replaced_files(instance, previous, using):
    for field_name, (storage, name) in previous.items():
        current = getattr(instance, field_name)
        if name != getattr(current, "name", current):
            transaction.on_commit(
                lambda storage=storage, name=name: delete_unreferenced_file(storage, name, using),
                using=using,
                robust=True,
            )


class AdminFileForm(forms.ModelForm):
    def clean(self):
        cleaned_data = super().clean()
        for name, field in self.fields.items():
            if isinstance(field, forms.FileField) and not field.required and cleaned_data.get(name) is False:
                # Django's clear sentinel is False. Normalize it to the empty
                # model value so optional demo controls can clear a model field
                # whose original (server) definition still has blank=False.
                cleaned_data[name] = ""
        return cleaned_data


class AdminFileMixin:
    form = AdminFileForm

    def formfield_for_dbfield(self, db_field, request, **kwargs):
        if isinstance(db_field, models.FileField):
            kwargs.setdefault("widget", ProjectAdminFileWidget)
        formfield = super().formfield_for_dbfield(db_field, request, **kwargs)
        if isinstance(db_field, models.FileField) and formfield and getattr(settings, "DEMO_MODE", False):
            # Demo lessons can keep their title and description after their
            # video is removed, so a replacement can be uploaded later.
            formfield.required = False
            formfield.widget.is_required = False
        return formfield

    def save_model(self, request, obj, form, change):
        using = router.db_for_write(type(obj), instance=obj)
        previous = file_snapshot(obj, using) if change else {}
        super().save_model(request, obj, form, change)
        release_replaced_files(obj, previous, using)

    def save_formset(self, request, form, formset, change):
        snapshots = []
        for inline_form in formset.forms:
            if inline_form.has_changed() and not inline_form.cleaned_data.get("DELETE"):
                instance = inline_form.instance
                using = router.db_for_write(type(instance), instance=instance)
                snapshots.append((instance, file_snapshot(instance, using), using))
        super().save_formset(request, form, formset, change)
        for instance, previous, using in snapshots:
            release_replaced_files(instance, previous, using)
