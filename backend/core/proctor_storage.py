from pathlib import Path
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.urls import reverse

class ProctorEvidenceStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=Path(settings.BASE_DIR) / "storage" / "proctor_evidence",
                         file_permissions_mode=0o600, directory_permissions_mode=0o700)
    def url(self, name):
        return reverse("intellect:proctor-evidence", kwargs={"evidence_id": Path(name).stem})

def proctor_evidence_storage():
    return ProctorEvidenceStorage()

def evidence_upload_to(instance, filename):
    return f"{instance.event.exam_id}/{instance.pk}.jpg"
