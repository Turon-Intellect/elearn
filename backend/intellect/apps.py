from django.apps import AppConfig


class IntellectConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "intellect"
    verbose_name = "E-Learning Intellekt"

    def ready(self):
        from . import proctor_signals  # noqa: F401
