from django.db import migrations, models
from django.conf import settings
import django.db.models.deletion
import intellect.fields

class CreateCredentialIfMissing(migrations.CreateModel):
    """Some legacy databases created this table outside migration history."""
    def database_forwards(self, app_label, schema_editor, from_state, to_state):
        model = to_state.apps.get_model(app_label, self.name)
        if model._meta.db_table not in schema_editor.connection.introspection.table_names():
            super().database_forwards(app_label, schema_editor, from_state, to_state)

    def database_backwards(self, app_label, schema_editor, from_state, to_state):
        # Never drop an adopted table containing existing credentials.
        pass

def encrypt_existing(apps, schema_editor):
    Credential = apps.get_model("main_video", "UserPlatformCredential")
    for item in Credential.objects.using(schema_editor.connection.alias).exclude(password="").iterator():
        item.save(update_fields=["password"])

class Migration(migrations.Migration):
    dependencies = [("main_video", "0007_lessonresource_faceenrollment")]
    operations = [
        CreateCredentialIfMissing(name="UserPlatformCredential", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("platform_name", models.CharField(max_length=255)),
            ("platform_link", models.CharField(max_length=500, blank=True)),
            ("username", models.CharField(max_length=255, blank=True)),
            ("password", models.CharField(max_length=255, blank=True)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("updated_at", models.DateTimeField(auto_now=True)),
            ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="platform_credentials", related_query_name="platform_credential", to=settings.AUTH_USER_MODEL)),
        ], options={"ordering": ["-updated_at", "-id"], "indexes": [models.Index(fields=["user", "updated_at"], name="main_video__user_id_82db5e_idx")]}),
        migrations.AlterField(model_name="users", name="role", field=models.CharField(max_length=20, default="student", choices=[("student", "Student"), ("teacher", "Teacher"), ("leader", "Rahbar"), ("admin", "Admin")])),
        migrations.AlterField(model_name="userplatformcredential", name="password", field=intellect.fields.EncryptedCredentialField(blank=True)),
        migrations.RunPython(encrypt_existing, migrations.RunPython.noop),
    ]
