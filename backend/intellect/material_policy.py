from django.conf import settings

MIB = 1024 * 1024
FORMATS = {
    "presentation": (".pdf", ".ppt", ".pptx", ".odp"),
    "lecture": (".pdf", ".txt", ".doc", ".docx", ".odt"),
    "literature": (".pdf", ".txt", ".doc", ".docx", ".epub", ".djvu"),
    "software": (".exe", ".msi", ".zip", ".7z", ".rar"),
}

def upload_limit(kind):
    if kind == "software":
        return int(getattr(settings, "SOFTWARE_MATERIAL_MAX_UPLOAD_SIZE", 2 * 1024 * MIB))
    return int(getattr(settings, "DOCUMENT_MATERIAL_MAX_UPLOAD_SIZE", 100 * MIB))

def upload_policy():
    return {kind: {"max_bytes": upload_limit(kind), "extensions": list(extensions)} for kind, extensions in FORMATS.items()}
