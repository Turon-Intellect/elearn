from pathlib import Path, PurePosixPath
import subprocess
import tempfile
import uuid
import zipfile
import struct

from django.conf import settings
from rest_framework import serializers
from .material_policy import upload_limit


def validate_upload(file, kind="document"):
    if not file:
        return file
    limit = 500 * 1024 * 1024 if kind == "video" else upload_limit(kind)
    if file.size <= 0 or file.size > limit:
        raise serializers.ValidationError("Fayl bo‘sh yoki ruxsat etilgan hajmdan katta.")
    suffix = Path(file.name).suffix.lower()
    file.seek(0)
    head = file.read(512)
    file.seek(0)
    if kind == "software":
        if suffix == ".exe":
            if not head.startswith(b"MZ") or len(head) < 64:
                raise serializers.ValidationError("Fayl kontenti EXE dasturi emas.")
            offset = struct.unpack_from("<I", head, 0x3C)[0]
            if offset < 64 or offset > file.size - 24:
                raise serializers.ValidationError("EXE sarlavhasi noto‘g‘ri yoki fayl to‘liq emas.")
            file.seek(offset)
            if file.read(4) != b"PE\x00\x00":
                raise serializers.ValidationError("EXE faylining PE sarlavhasi topilmadi.")
        elif suffix == ".msi":
            if not head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
                raise serializers.ValidationError("Fayl kontenti MSI o‘rnatish paketiga mos emas.")
        elif suffix == ".zip":
            try:
                with zipfile.ZipFile(file) as archive:
                    entries = archive.infolist()
                    if len(entries) > 20000 or sum(entry.file_size for entry in entries) > 8 * 1024 ** 3:
                        raise ValueError("Archive expansion limit")
                    for entry in entries:
                        name = entry.filename.replace("\\", "/")
                        path = PurePosixPath(name)
                        if path.is_absolute() or ".." in path.parts or ":" in name or entry.flag_bits & 1:
                            raise ValueError("Unsafe archive entry")
            except (ValueError, zipfile.BadZipFile, KeyError) as error:
                raise serializers.ValidationError("ZIP arxivi buzilgan yoki ruxsat etilmagan yo‘llarni o‘z ichiga oladi.") from error
        elif suffix == ".7z":
            if not head.startswith(b"7z\xbc\xaf\x27\x1c"):
                raise serializers.ValidationError("Fayl kontenti 7Z arxiviga mos emas.")
        elif suffix == ".rar":
            if not head.startswith((b"Rar!\x1a\x07\x00", b"Rar!\x1a\x07\x01\x00")):
                raise serializers.ValidationError("Fayl kontenti RAR arxiviga mos emas.")
        else:
            raise serializers.ValidationError("Dastur uchun EXE, MSI, ZIP, 7Z yoki RAR faylini tanlang.")
    elif suffix == ".pdf":
        if not head.startswith(b"%PDF-"):
            raise serializers.ValidationError("Faylning haqiqiy kontenti PDF emas.")
        file.seek(max(0, file.size - 2048))
        if b"%%EOF" not in file.read():
            raise serializers.ValidationError("PDF fayli to‘liq emas.")
    elif suffix in {".docx", ".pptx", ".odt", ".odp", ".epub"}:
        try:
            file.seek(0)
            with zipfile.ZipFile(file) as archive:
                entries = archive.infolist()
                if len(entries) > 3000 or sum(entry.file_size for entry in entries) > 200 * 1024 * 1024:
                    raise ValueError("Archive expansion limit")
                names = {entry.filename for entry in entries}
                for name in names:
                    path = PurePosixPath(name.replace("\\", "/"))
                    if path.is_absolute() or ".." in path.parts or ":" in name or "vbaproject.bin" in name.lower():
                        raise ValueError("Unsafe archive entry")
                expected = {".docx": "word/document.xml", ".pptx": "ppt/presentation.xml", ".odt": "content.xml", ".odp": "content.xml", ".epub": "mimetype"}[suffix]
                if expected not in names:
                    raise ValueError("Incorrect document container")
        except (ValueError, zipfile.BadZipFile, KeyError) as error:
            raise serializers.ValidationError("Hujjat kontenti kengaytmasiga mos emas yoki xavfsiz emas.") from error
    elif suffix == ".txt":
        if file.size > 10 * 1024 * 1024:
            raise serializers.ValidationError("TXT fayli 10 MB dan oshmasin.")
        file.seek(0)
        try:
            text = file.read().decode("utf-8-sig")
            if "\x00" in text:
                raise ValueError()
        except (UnicodeError, ValueError) as error:
            raise serializers.ValidationError("TXT fayli UTF-8 matn bo‘lishi kerak.") from error
    elif suffix in {".doc", ".ppt"}:
        if not head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            raise serializers.ValidationError("Fayl kontenti eski Office hujjatiga mos emas.")
    elif suffix == ".djvu":
        if not head.startswith(b"AT&TFORM") or head[12:16] not in (b"DJVU", b"DJVM"):
            raise serializers.ValidationError("Fayl kontenti DJVU hujjatiga mos emas.")
    elif kind == "video" and suffix in {".mp4", ".m4v", ".mov", ".webm"}:
        if not ((suffix == ".webm" and head.startswith(b"\x1aE\xdf\xa3")) or (suffix != ".webm" and head[4:8] == b"ftyp")):
            raise serializers.ValidationError("Video kontenti kengaytmasiga mos emas.")
    else:
        raise serializers.ValidationError("Fayl formati ruxsat etilmagan.")
    file.seek(0)
    scanner = getattr(settings, "ANTIVIRUS_EXECUTABLE", "")
    if scanner:
        with tempfile.TemporaryDirectory() as folder:
            scan_path = Path(folder) / f"upload{suffix}"
            with scan_path.open("wb") as output:
                for chunk in file.chunks():
                    output.write(chunk)
            try:
                result = subprocess.run([scanner, "--no-summary", str(scan_path)], capture_output=True,
                    timeout=int(getattr(settings, "MATERIAL_ANTIVIRUS_TIMEOUT", 600)), shell=False)
            except (OSError, subprocess.TimeoutExpired) as error:
                raise serializers.ValidationError("Antivirus tekshiruvi tugamadi. Qayta urinib ko‘ring.") from error
            if result.returncode != 0:
                raise serializers.ValidationError("Antivirus faylni qabul qilmadi yoki tekshirish bajarilmadi.")
        file.seek(0)
    file.name = f"{uuid.uuid4().hex}{suffix}"
    return file
