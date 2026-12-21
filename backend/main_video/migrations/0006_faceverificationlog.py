from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("main_video", "0004_certificate_soha"),
    ]

    operations = [
        migrations.CreateModel(
            name="FaceVerificationLog",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("resource_type", models.CharField(choices=[("login", "Login"), ("video", "Video"), ("section_quiz", "Section quiz"), ("category_quiz", "Category quiz"), ("live_quiz", "Live quiz")], max_length=32)),
                ("resource_id", models.PositiveBigIntegerField()),
                ("is_match", models.BooleanField(default=False)),
                ("similarity_score", models.FloatField(default=0)),
                ("threshold", models.FloatField(default=0)),
                ("failure_streak_after", models.PositiveSmallIntegerField(default=0)),
                ("expires_at", models.DateTimeField(blank=True, null=True)),
                ("deactivated_account", models.BooleanField(default=False)),
                ("details", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="face_verification_logs",
                        related_query_name="face_verification_log",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at", "-id"],
            },
        ),
        migrations.AddIndex(
            model_name="faceverificationlog",
            index=models.Index(fields=["user", "created_at"], name="main_video__user_id_af346b_idx"),
        ),
        migrations.AddIndex(
            model_name="faceverificationlog",
            index=models.Index(fields=["user", "resource_type", "resource_id", "created_at"], name="main_video__user_id_8edf64_idx"),
        ),
        migrations.AddIndex(
            model_name="faceverificationlog",
            index=models.Index(fields=["user", "resource_type", "resource_id", "is_match"], name="main_video__user_id_1f12e7_idx"),
        ),
    ]
