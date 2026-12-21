from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import models

PREFIX = "enc:v1:"


def cipher():
    from cryptography.fernet import Fernet
    key = getattr(settings, "CREDENTIAL_ENCRYPTION_KEY", "")
    if not key:
        raise ImproperlyConfigured("Credential encryption key sozlanmagan.")
    return Fernet(key.encode("ascii"))


class EncryptedCredentialField(models.TextField):
    description = "Encrypted external platform credential"

    def from_db_value(self, value, expression, connection):
        if not value or not value.startswith(PREFIX):
            return value
        try:
            return cipher().decrypt(value[len(PREFIX):].encode("ascii")).decode("utf-8")
        except Exception as error:
            raise ImproperlyConfigured("Credential saqlash kaliti mos emas yoki ma’lumot buzilgan.") from error

    def get_prep_value(self, value):
        value = super().get_prep_value(value)
        if not value or value.startswith(PREFIX):
            return value
        return PREFIX + cipher().encrypt(value.encode("utf-8")).decode("ascii")
