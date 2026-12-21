import mimetypes
import os
import re
from dataclasses import dataclass

from django.http import FileResponse, HttpResponse, StreamingHttpResponse
from django.urls import reverse
from django.utils.http import http_date


DEFAULT_CHUNK_SIZE = 1024 * 1024
RANGE_HEADER_RE = re.compile(r"bytes=(\d*)-(\d*)$")


@dataclass(frozen=True)
class ByteRange:
    start: int
    end: int
    file_size: int

    @property
    def length(self) -> int:
        return self.end - self.start + 1


def build_video_stream_url(video_id, request=None):
    url = reverse("videos-stream", kwargs={"pk": video_id})
    if request is None:
        return url
    return request.build_absolute_uri(url)


def guess_content_type(file_path):
    return mimetypes.guess_type(file_path)[0] or "application/octet-stream"


def parse_range_header(range_header, file_size):
    if not range_header:
        return None

    normalized_header = range_header.strip()
    if "," in normalized_header:
        raise ValueError("Multiple byte ranges are not supported.")

    match = RANGE_HEADER_RE.fullmatch(normalized_header)
    if not match:
        raise ValueError("Invalid Range header.")

    start_text, end_text = match.groups()
    if start_text == "" and end_text == "":
        raise ValueError("Empty Range header.")

    if file_size < 1:
        raise ValueError("Cannot satisfy a range request for an empty file.")

    if start_text == "":
        suffix_length = int(end_text)
        if suffix_length <= 0:
            raise ValueError("Invalid suffix byte range.")
        start = max(file_size - suffix_length, 0)
        end = file_size - 1
        return ByteRange(start=start, end=end, file_size=file_size)

    start = int(start_text)
    if start < 0 or start >= file_size:
        raise ValueError("Range start is outside of the file.")

    if end_text == "":
        end = file_size - 1
    else:
        end = min(int(end_text), file_size - 1)
        if end < start:
            raise ValueError("Range end is before range start.")

    return ByteRange(start=start, end=end, file_size=file_size)


def iter_file_range(file_path, start, end, chunk_size=DEFAULT_CHUNK_SIZE):
    with open(file_path, "rb") as file_handle:
        file_handle.seek(start)
        remaining = end - start + 1

        while remaining > 0:
            chunk = file_handle.read(min(chunk_size, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def build_range_not_satisfiable_response(file_size):
    response = HttpResponse(status=416)
    response["Accept-Ranges"] = "bytes"
    response["Content-Range"] = f"bytes */{file_size}"
    return response


def build_video_stream_response(file_path, range_header=None):
    file_size = os.path.getsize(file_path)
    content_type = guess_content_type(file_path)
    file_name = os.path.basename(file_path)
    last_modified = http_date(os.path.getmtime(file_path))

    if not range_header:
        response = FileResponse(open(file_path, "rb"), content_type=content_type)
        response["Content-Length"] = str(file_size)
        response["Accept-Ranges"] = "bytes"
        response["Content-Disposition"] = f'inline; filename="{file_name}"'
        response["Last-Modified"] = last_modified
        return response

    byte_range = parse_range_header(range_header, file_size)
    response = StreamingHttpResponse(
        iter_file_range(file_path, byte_range.start, byte_range.end),
        status=206,
        content_type=content_type,
    )
    response["Content-Length"] = str(byte_range.length)
    response["Content-Range"] = (
        f"bytes {byte_range.start}-{byte_range.end}/{byte_range.file_size}"
    )
    response["Accept-Ranges"] = "bytes"
    response["Content-Disposition"] = f'inline; filename="{file_name}"'
    response["Last-Modified"] = last_modified
    return response
