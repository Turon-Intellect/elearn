from pathlib import Path

from django.conf import settings
from django.contrib.admin.views.decorators import staff_member_required
from django.core.files.storage import FileSystemStorage
from django.http import FileResponse, Http404, HttpResponseForbidden
from django.urls import reverse
from django.views.decorators.http import require_safe


class PrivateMediaStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=Path(settings.BASE_DIR) / "storage" / "private_media")

    def url(self, name):
        return reverse("private-media", kwargs={"path": name})


def private_media_storage():
    return PrivateMediaStorage()


@require_safe
@staff_member_required
def private_media_view(request, path):
    permission = "main_video.view_faceenrollment" if path.startswith("faces/") else "main_video.view_lessonresource"
    if not request.user.has_perm(permission):
        return HttpResponseForbidden()
    storage = private_media_storage()
    if not storage.exists(path):
        raise Http404()
    return FileResponse(storage.open(path, "rb"), as_attachment=True, filename=Path(path).name)
