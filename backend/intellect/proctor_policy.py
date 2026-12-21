from rest_framework import serializers

DEFAULT_POLICY = {"strict": False, "warning_limit": 3, "track_pointer": True, "pointer_grace_ms": 1500,
    "shuffle_options": True, "mode": "ordinary", "camera_enabled": False, "store_camera_frames": False,
    "evidence_retention_hours": 24}

def validate_proctor_policy(value):
    if not isinstance(value, dict) or set(value) - set(DEFAULT_POLICY):
        raise serializers.ValidationError("Nazorat siyosati maydonlari noto‘g‘ri.")
    for key in ("strict", "track_pointer", "shuffle_options", "camera_enabled", "store_camera_frames"):
        if key in value and type(value[key]) is not bool:
            raise serializers.ValidationError(f"{key} true yoki false bo‘lsin.")
    for key, low, high in (("warning_limit",1,20),("pointer_grace_ms",250,10000),("evidence_retention_hours",1,168)):
        if key in value and (type(value[key]) is not int or not low <= value[key] <= high):
            raise serializers.ValidationError(f"{key}: {low}..{high} oralig‘ida bo‘lsin.")
    if value.get("mode", "ordinary") not in ("ordinary", "controlled"):
        raise serializers.ValidationError("Rejim ordinary yoki controlled bo‘lsin.")
    if value.get("camera_enabled") and value.get("mode", "ordinary") != "controlled":
        raise serializers.ValidationError("Kamera faqat nazoratli controlled rejimda yoqiladi.")
    if value.get("store_camera_frames") and not value.get("camera_enabled"):
        raise serializers.ValidationError("Kadr saqlash uchun kamera nazorati yoqilgan bo‘lsin.")
    return value

def course_policy(course):
    from .models import CourseAudience
    audience = CourseAudience.objects.filter(course=course).first() if course else None
    value = {**DEFAULT_POLICY, **(audience.security_policy if audience else {})}
    validate_proctor_policy(value)
    return value
