from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver
from .models import ProctorEvidence


@receiver(post_delete, sender=ProctorEvidence, dispatch_uid="intellect.proctor_evidence_delete")
def delete_camera_file_after_commit(sender, instance, **kwargs):
    """Django does not delete FileField content on cascade by itself."""
    if instance.image:
        storage, name = instance.image.storage, instance.image.name
        transaction.on_commit(lambda: storage.delete(name))
