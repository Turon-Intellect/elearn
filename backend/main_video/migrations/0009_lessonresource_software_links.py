from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [("main_video", "0008_leader_encrypted_credentials")]
    operations = [
        migrations.AddField(model_name="lessonresource", name="external_url", field=models.URLField(max_length=2048, blank=True, default="")),
        migrations.AddField(model_name="lessonresource", name="original_filename", field=models.CharField(max_length=255, blank=True, default="")),
        migrations.AlterField(model_name="lessonresource", name="kind", field=models.CharField(max_length=20, choices=[("presentation", "Mavzu prezentatsiyasi"), ("lecture", "Ma’ruza matni"), ("literature", "Foydali adabiyotlar"), ("software", "Dasturlar")])),
    ]
