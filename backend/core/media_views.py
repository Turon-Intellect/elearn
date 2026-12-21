


import os
from urllib.parse import unquote

from django.conf import settings
from django.http import Http404
from django.utils._os import safe_join
from django.views.decorators.http import require_safe

from main_video.video_stream import (
    build_range_not_satisfiable_response,
    build_video_stream_response,
)


@require_safe
def media_stream_view(request, path):
    relative_path = unquote(path or "")
    from intellect.media_access import authorize_media
    from django.http import HttpResponseForbidden
    if not authorize_media(request, relative_path):
        return HttpResponseForbidden("Faylga kirishga ruxsat yo‘q.")

    try:
        file_path = safe_join(settings.MEDIA_ROOT, relative_path)
    except ValueError as exc:
        raise Http404("Invalid media path.") from exc

    if not file_path or not os.path.exists(file_path) or not os.path.isfile(file_path):
        raise Http404("Media file not found.")

    range_header = request.headers.get("Range")
    try:
        return build_video_stream_response(file_path, range_header=range_header)
    except ValueError:
        return build_range_not_satisfiable_response(os.path.getsize(file_path))
