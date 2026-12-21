SENSITIVE_KEYS = ("password", "token", "secret", "selfie", "biometric", "reference_image", "private_key", "authorization")


def sanitize_metadata(value, depth=0):
    if depth > 4:
        return "[truncated]"
    if isinstance(value, dict):
        return {str(key)[:80]: sanitize_metadata(item, depth + 1) for key, item in list(value.items())[:50]
                if not any(word in str(key).lower() for word in SENSITIVE_KEYS)}
    if isinstance(value, (list, tuple)):
        return [sanitize_metadata(item, depth + 1) for item in value[:50]]
    if isinstance(value, str):
        return value[:1000]
    if value is None or isinstance(value, (int, float, bool)):
        return value
    return str(value)[:1000]


def audit(actor, action, instance=None, metadata=None, **extra):
    from .models import AuditLog
    return AuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action, object_type=instance._meta.label if instance is not None else "",
        object_id=str(instance.pk) if instance is not None else "", metadata=sanitize_metadata({**(metadata or {}), **extra}),
    )
