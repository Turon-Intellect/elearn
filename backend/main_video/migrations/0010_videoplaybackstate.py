from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):
    dependencies = [("main_video", "0009_lessonresource_software_links")]
    operations = [migrations.CreateModel(name="VideoPlaybackState", fields=[
        ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
        ("duration_seconds", models.FloatField()),
        ("max_position_seconds", models.FloatField(default=0)),
        ("position_seconds", models.FloatField(default=0)),
        ("credit_seconds", models.FloatField(default=0.5)),
        ("is_playing", models.BooleanField(default=False)),
        ("saw_end", models.BooleanField(default=False)),
        ("media_signature", models.CharField(max_length=100)),
        ("last_tick_at", models.DateTimeField(default=django.utils.timezone.now)),
        ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playback_states", to=settings.AUTH_USER_MODEL)),
        ("video", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playback_states", to="main_video.video")),
    ], options={"constraints": [models.UniqueConstraint(fields=("user", "video"), name="uniq_user_video_playback")]})]
