import os
import secrets
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured


def local_secret(base_dir, name, generator=None):
    """A stable demo-only secret in an unserved, git-ignored directory."""
    folder = Path(base_dir) / "storage" / "secrets"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / name
    try:
        descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        return target.read_text(encoding="ascii").strip()
    value = (generator or (lambda: secrets.token_urlsafe(64)))()
    with os.fdopen(descriptor, "w", encoding="ascii") as output:
        output.write(value)
    return value


def require_env(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise ImproperlyConfigured(f"Production sozlamasi kiritilmagan: {name}")
    return value
