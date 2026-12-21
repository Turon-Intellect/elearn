from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import core.private_storage


class Migration(migrations.Migration):
    dependencies = [("main_video", "0006_faceverificationlog")]
    operations = [
        migrations.CreateModel(
            name="FaceEnrollment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("reference_image", models.ImageField(storage=core.private_storage.private_media_storage, upload_to="faces/")),
                ("enabled", models.BooleanField(default=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="face_enrollment", to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="LessonResource",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("kind", models.CharField(choices=[("presentation", "Mavzu prezentatsiyasi"), ("lecture", "Ma’ruza matni"), ("literature", "Foydali adabiyotlar")], max_length=20)),
                ("title", models.CharField(max_length=255)),
                ("file", models.FileField(blank=True, storage=core.private_storage.private_media_storage, upload_to="lessons/")),
                ("lecture_text", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("video", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="resources", to="main_video.video")),
            ],
            options={"ordering": ("kind", "id")},
        ),
    ]
