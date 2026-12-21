import uuid
from django.conf import settings
from django.contrib.auth import authenticate
from rest_framework.exceptions import AuthenticationFailed
from django.core.cache import cache
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from main_video import certificate_services
from main_video.face_verification import (
    FaceVerificationError,
    build_face_verification_status,
    verify_user_face,
)
from main_video.optimized_context import build_quiz_serializer_context, build_video_access_map, build_video_serializer_context
from main_video.exam_face_access import requires_test_face, assert_test_face_session
from main_video.models import (
    Users, QuizResult, Question, Quiz, Certificate, CertificateType, Elons, UserPlatformCredential,
    VideoProgress, SectionProgress, CourseProgress,
)

build_certificate_public_url = certificate_services.build_certificate_public_url
build_certificate_public_file_url = certificate_services.build_certificate_public_file_url
build_certificate_qr_payload_url = certificate_services.build_certificate_qr_payload_url
certificate_serial_number = certificate_services.certificate_serial_number
save_certificate_file = certificate_services.save_certificate_file


def has_uploaded_certificate_file(certificate):
    return certificate_services.has_uploaded_certificate_file(certificate)


# ----------------------------
# JWT Token Serializer
# ----------------------------
def _face_result_summary_payload(face_result):
    return {
        "similarity_score": face_result.get("similarity_score"),
        "similarity_percent": face_result.get("similarity_percent", face_result.get("similarity_score")),
        "threshold": face_result.get("threshold"),
        "required_similarity_percent": face_result.get(
            "required_similarity_percent",
            face_result.get("threshold"),
        ),
        "face_verification_detail": face_result.get("detail"),
    }


def _login_progress_payload(user):
    video_progresses = list(
        VideoProgress.objects.filter(user=user, is_completed=True)
        .select_related("video__section__course")
        .order_by("video__section__course_id", "video__section_id", "video_id")
    )
    section_progresses = list(
        SectionProgress.objects.filter(user=user)
        .select_related("section__course")
        .order_by("section__course_id", "section_id")
    )
    course_progresses = list(
        CourseProgress.objects.filter(user=user)
        .select_related("course")
        .order_by("course_id")
    )

    return {
        "watched_video_ids": [progress.video_id for progress in video_progresses],
        "completed_section_ids": [
            progress.section_id
            for progress in section_progresses
            if progress.is_completed
        ],
        "completed_course_ids": [
            progress.course_id
            for progress in course_progresses
            if progress.is_completed
        ],
        "video_progress": [
            {
                "video_id": progress.video_id,
                "section_id": getattr(progress.video, "section_id", None),
                "course_id": getattr(getattr(progress.video, "section", None), "course_id", None),
                "is_completed": progress.is_completed,
                "completed_at": progress.completed_at,
            }
            for progress in video_progresses
        ],
        "section_progress": [
            {
                "section_id": progress.section_id,
                "course_id": getattr(progress.section, "course_id", None),
                "is_completed": progress.is_completed,
                "score_percent": progress.score_percent,
                "completed_at": progress.completed_at,
            }
            for progress in section_progresses
        ],
        "course_progress": [
            {
                "course_id": progress.course_id,
                "is_completed": progress.is_completed,
                "progress_percent": progress.progress_percent,
                "completed_at": progress.completed_at,
            }
            for progress in course_progresses
        ],
    }


class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    selfie = serializers.ImageField(required=False, write_only=True)
    selfie_base64 = serializers.CharField(required=False, write_only=True)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        from intellect.authentication import session_version
        token["sv"] = session_version(user)

        # Yangi brauzer/qurilma uchun noyob session_id qo'shamiz
        session_id = str(uuid.uuid4())
        token["session_id"] = session_id
        # Cache da 30 kun saqlanadi (refresh token muddati bilan bir xil bo'lishi maqsadga muvofiq)
        cache.set(f"user_session_{user.id}", session_id, timeout=30 * 24 * 60 * 60)

        return token

    def validate(self, attrs):
        from .face_verification import requires_face_verification
        user = authenticate(request=self.context.get("request"), **{
            self.username_field: attrs.get(self.username_field), "password": attrs.get("password"),
        })
        if user is None:
            raise AuthenticationFailed(self.error_messages["no_active_account"], "no_active_account")
        face_result = {
            "verified": True,
            "requires_face_verification": False,
            "face_verification_expires_at": None,
            "detail": "Bu hisobda Face ID namuna rasmi kiritilmagan.",
        }
        if requires_face_verification(user):
            if not attrs.get("selfie") and not attrs.get("selfie_base64"):
                raise serializers.ValidationError({"detail": "Kamera orqali yuzingizni tasdiqlang.", "face_id_required": True})
            try:
                face_result = verify_user_face(
                    user=user, resource_type="login", resource_id=user.pk,
                    selfie_file=attrs.get("selfie"), selfie_base64=attrs.get("selfie_base64"),
                    request=self.context.get("request"),
                )
            except FaceVerificationError as exc:
                raise serializers.ValidationError({"detail": exc.message, "face_id_required": True}) from exc
            if not face_result["verified"]:
                raise serializers.ValidationError({"detail": face_result["detail"], "face_id_required": True})
        # JWTs are issued only after both password and required face checks pass.
        from intellect.authentication import login_gate
        login_gate(user, self.context.get("request"))
        data = super().validate(attrs)

        data["role"] = self.user.role
        data["face_verification_required"] = face_result["requires_face_verification"]
        data["face_verification_expires_at"] = face_result["face_verification_expires_at"]
        data.update(_face_result_summary_payload(face_result))
        data["progress"] = _login_progress_payload(self.user)
        return data


# ----------------------------
# User Serializer
# ----------------------------
class _UserPasswordSerializerMixin:
    def _extract_password(self, validated_data):
        password = validated_data.pop("password", None)
        if password == "":
            return None
        return password

    def create(self, validated_data):
        password = self._extract_password(validated_data)
        user = super().create(validated_data)
        if password:
            user.set_password(password)
        elif not user.password:
            user.set_unusable_password()
        user.save(update_fields=["password"])
        return user

    def update(self, instance, validated_data):
        password = self._extract_password(validated_data)
        user = super().update(instance, validated_data)
        if password:
            user.set_password(password)
            user.save(update_fields=["password"])
        return user


class UserModelSerializer(_UserPasswordSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = '__all__'
        extra_kwargs = {
            "password": {"write_only": True, "required": False},
        }


class UserOneSerializer(_UserPasswordSerializerMixin, serializers.ModelSerializer):
    group = serializers.SerializerMethodField()
    platform_credentials = serializers.SerializerMethodField()
    admin_summary = serializers.SerializerMethodField()

    class Meta:
        model = Users
        fields = '__all__'
        extra_kwargs = {
            "password": {"write_only": True, "required": False},
        }
        read_only_fields = ("id", "username", "hemis_id", "hemis_teacher_id", "role", "is_staff", "is_superuser", "is_active", "group", "date_joined", "last_login", "groups", "user_permissions")

    def validate(self, attrs):
        forbidden = {"role", "is_staff", "is_superuser", "is_active", "groups", "user_permissions", "group", "hemis_id", "hemis_teacher_id", "password"} & set(self.initial_data)
        if forbidden:
            raise serializers.ValidationError("Hisob huquqlari va parolni profil orqali o‘zgartirish mumkin emas.")
        return attrs

    def get_admin_summary(self, obj):
        from intellect.access import is_admin
        request = self.context.get("request")
        if not request or request.user.pk != obj.pk or not is_admin(request.user):
            return None
        from django.db.models import Count, Q
        return Users.objects.aggregate(total_users=Count("pk"), active_users=Count("pk", filter=Q(is_active=True)),
            students=Count("pk", filter=Q(role="student")), teachers=Count("pk", filter=Q(role="teacher")))

    def get_group(self, obj):
        return obj.group.name if obj.group else None

    def get_platform_credentials(self, obj):
        return UserPlatformCredentialSerializer(obj.platform_credentials.all(), many=True).data


class UserPlatformCredentialSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPlatformCredential
        fields = [
            "id",
            "platform_name",
            "platform_link",
            "username",
            "password",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class FaceVerificationRequestSerializer(serializers.Serializer):
    RESOURCE_TYPE_CHOICES = [
        ("video", "Video"),
        ("section_quiz", "Section quiz"),
        ("category_quiz", "Category quiz"),
        ("live_quiz", "Live quiz"),
    ]

    resource_type = serializers.ChoiceField(choices=RESOURCE_TYPE_CHOICES)
    resource_id = serializers.IntegerField(min_value=1)
    selfie = serializers.ImageField(required=False, write_only=True)
    file = serializers.ImageField(required=False, write_only=True)
    image = serializers.ImageField(required=False, write_only=True)
    photo = serializers.ImageField(required=False, write_only=True)
    selfie_base64 = serializers.CharField(required=False, allow_blank=False, write_only=True)

    def validate(self, attrs):
        selfie_file = (
            attrs.get("selfie")
            or attrs.get("file")
            or attrs.get("image")
            or attrs.get("photo")
        )
        selfie_base64 = attrs.get("selfie_base64")
        
        # Face ID o'chirilganligi sababli rasm majburiy emas
        # if not selfie_file and not selfie_base64:
        #     raise serializers.ValidationError({"selfie": "Selfie rasm yoki selfie_base64 yuborilishi kerak."})

        attrs["selfie"] = selfie_file
        return attrs


class StudentPasswordResetSerializer(serializers.Serializer):
    hemis_id = serializers.CharField(required=False, allow_blank=False)
    student_id = serializers.IntegerField(required=False)
    user_id = serializers.IntegerField(required=False, write_only=True)
    birth_date = serializers.DateField(required=False, input_formats=["%Y-%m-%d", "%d.%m.%Y", "%d-%m-%Y"])
    date_of_birth = serializers.CharField(required=False, write_only=True)
    birth_day = serializers.IntegerField(required=False, min_value=1, max_value=31)
    day = serializers.IntegerField(required=False, min_value=1, max_value=31, write_only=True)
    current_password = serializers.CharField(required=False, write_only=True, trim_whitespace=False)
    old_password = serializers.CharField(required=False, write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(required=False, write_only=True, trim_whitespace=False)
    new_password1 = serializers.CharField(required=False, write_only=True, trim_whitespace=False)
    new_password2 = serializers.CharField(required=False, write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(required=False, write_only=True, trim_whitespace=False)

    def _parse_birth_identity(self, attrs):
        birth_date = attrs.get("birth_date")
        raw_date_of_birth = attrs.get("date_of_birth")
        birth_day = attrs.get("birth_day") or attrs.get("day")

        if birth_date is None and raw_date_of_birth not in (None, ""):
            raw_value = str(raw_date_of_birth).strip()
            if raw_value.isdigit():
                birth_day = int(raw_value)
            else:
                date_parser = serializers.DateField(
                    input_formats=["%Y-%m-%d", "%d.%m.%Y", "%d-%m-%Y"]
                )
                try:
                    birth_date = date_parser.to_internal_value(raw_value)
                except serializers.ValidationError:
                    raise serializers.ValidationError(
                        {"date_of_birth": "Sana to'liq formatda yoki faqat kun raqami ko'rinishida yuborilishi kerak."}
                    )

        return birth_date, birth_day

    def validate(self, attrs):
        student_id = attrs.get("student_id") or attrs.get("user_id")
        birth_date, birth_day = self._parse_birth_identity(attrs)
        require_birth_date = self.context.get("require_birth_date", True)
        require_hemis_id = self.context.get("require_hemis_id", True)

        if birth_date is not None:
            attrs["birth_date"] = birth_date
            attrs["birth_day"] = birth_date.day
        elif birth_day is not None:
            attrs["birth_day"] = birth_day

        if require_birth_date and birth_date is None and birth_day is None:
            raise serializers.ValidationError({"birth_date": "Tug'ilgan sana yoki kuni kiritilishi kerak."})
        if birth_date is not None:
            attrs["birth_date"] = birth_date

        if student_id is not None:
            attrs["student_id"] = student_id

        if require_hemis_id and not attrs.get("hemis_id") and student_id is None:
            raise serializers.ValidationError({"hemis_id": "HEMIS ID yoki student_id kiritilishi kerak."})

        if (birth_day is not None) and not attrs.get("hemis_id") and student_id is None:
            raise serializers.ValidationError({"student_id": "Faqat kun bilan tekshirish uchun student_id kerak."})

        new_password = attrs.get("new_password") or attrs.get("new_password1")
        confirm_password = attrs.get("confirm_password") or attrs.get("new_password2") or new_password

        if not new_password:
            raise serializers.ValidationError({"new_password": "Yangi parol kiritilishi kerak."})

        if new_password != confirm_password:
            raise serializers.ValidationError({"confirm_password": "Parollar mos emas."})

        request = self.context.get("request")
        user = self.context.get("user")
        if user is None and request is not None and getattr(request, "user", None) is not None:
            user = request.user if getattr(request.user, "is_authenticated", False) else None

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})

        attrs["new_password"] = new_password
        attrs["confirm_password"] = confirm_password
        return attrs

    def save(self, user):
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])
        return user


class StudentHemisIdRecoverySerializer(serializers.Serializer):
    student_id = serializers.IntegerField(required=False)
    user_id = serializers.IntegerField(required=False, write_only=True)
    birth_date = serializers.DateField(required=False, input_formats=["%Y-%m-%d", "%d.%m.%Y", "%d-%m-%Y"])
    date_of_birth = serializers.CharField(required=False, write_only=True)
    birth_day = serializers.IntegerField(required=False, min_value=1, max_value=31)
    day = serializers.IntegerField(required=False, min_value=1, max_value=31, write_only=True)

    def _parse_birth_identity(self, attrs):
        birth_date = attrs.get("birth_date")
        raw_date_of_birth = attrs.get("date_of_birth")
        birth_day = attrs.get("birth_day") or attrs.get("day")

        if birth_date is None and raw_date_of_birth not in (None, ""):
            raw_value = str(raw_date_of_birth).strip()
            if raw_value.isdigit():
                birth_day = int(raw_value)
            else:
                date_parser = serializers.DateField(
                    input_formats=["%Y-%m-%d", "%d.%m.%Y", "%d-%m-%Y"]
                )
                try:
                    birth_date = date_parser.to_internal_value(raw_value)
                except serializers.ValidationError:
                    raise serializers.ValidationError(
                        {"date_of_birth": "Sana to'liq formatda yoki faqat kun raqami ko'rinishida yuborilishi kerak."}
                    )

        return birth_date, birth_day

    def validate(self, attrs):
        student_id = attrs.get("student_id") or attrs.get("user_id")
        birth_date, birth_day = self._parse_birth_identity(attrs)

        if birth_date is not None:
            attrs["birth_date"] = birth_date
            attrs["birth_day"] = birth_date.day
        elif birth_day is not None:
            attrs["birth_day"] = birth_day
        else:
            raise serializers.ValidationError({"birth_date": "Tug'ilgan sana yoki kuni kiritilishi kerak."})

        if student_id is not None:
            attrs["student_id"] = student_id

        if birth_day is not None and student_id is None and birth_date is None:
            raise serializers.ValidationError({"student_id": "Faqat kun bilan tekshirish uchun student_id kerak."})
        return attrs


from rest_framework import serializers
from .models import (
    Group, Users, Category, Course, CourseProgress, Section, Missiya,
    Vazifa_bajarish, SectionProgress, Video, VideoProgress, VideoRating, Comment
)


class GroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ['id', 'name']


class UserSerializer(serializers.ModelSerializer):
    group = GroupSerializer(read_only=True)

    class Meta:
        model = Users
        fields = ['id', 'hemis_id', 'first_name', 'last_name', 'role', 'group']








from rest_framework import serializers
from main_video.models import Video, Comment, VideoRating, Users, VideoView
class CommentSerializer(serializers.ModelSerializer):
    user = serializers.StringRelatedField(read_only=True)  # userni hemid ko‘rsatadi
    user_image = serializers.URLField(source='user.image', read_only=True, allow_null=True)

    class Meta:
        model = Comment
        fields = ['id', 'user', 'user_image', 'video', 'comment', 'created_at']
        read_only_fields = ['id', 'user', 'user_image', 'created_at']

    def create(self, validated_data):
        request = self.context.get('request')
        validated_data['user'] = request.user
        return super().create(validated_data)


class VideoRatingSerializer(serializers.ModelSerializer):
    user = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = VideoRating
        fields = ['id', 'user', 'video', 'rating', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']

    def validate_rating(self, value):
        if not (1 <= value <= 5):
            raise serializers.ValidationError("Rating 1 dan 5 gacha bo‘lishi kerak")
        return value

    def create(self, validated_data):
        request = self.context.get('request')
        user = request.user
        video = validated_data['video']

        # Agar user oldin rating bergan bo‘lsa, update qilamiz
        obj, created = VideoRating.objects.update_or_create(
            user=user,
            video=video,
            defaults={'rating': validated_data['rating']}
        )
        return obj




class VideoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Video
        fields = [
            'id', 'title', 'video_file', 'small_description',
            'is_blocked', 'order', 'created_at', 'updated_at'
        ]


class VideoWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Video
        fields = [
            'id', 'title', 'video_file', 'section', 'small_description',
            'is_blocked', 'order', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

class VazifaBajarishSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vazifa_bajarish
        fields = ['id', 'file', 'description', 'score', 'is_approved', 'missiya', 'user', 'created_at']

class Missiyas(serializers.ModelSerializer):
    vazifalar = VazifaBajarishSerializer(many=True, read_only=True)  # related_name='vazifalar'

    class Meta:
        model = Missiya
        fields = ['id', 'description', 'file', 'vazifalar']

class SectionVazifaSerializer(serializers.ModelSerializer):
    missiyas = Missiyas(many=True, read_only=True)  # related_name='missiyas'

    class Meta:
        model = Section
        fields = ['id', 'title', 'course', 'small_description', 'is_blocked', 'missiyas']



class MissiyaSerializer(serializers.ModelSerializer):
    vazifalar = VazifaBajarishSerializer(source='vazifa_bajarish_set', many=True, read_only=True)

    class Meta:
        model = Missiya
        fields = ['id', 'description', 'file', 'vazifalar']



class MissiyaOneSerializer(serializers.ModelSerializer):

    class Meta:
        model = Missiya
        fields = ['id', 'description', 'file'   ]


class SectionSerializer(serializers.ModelSerializer):
    videos = VideoSerializer(source='video_set', many=True, read_only=True)
    missiyalar = MissiyaSerializer(source='missiya_set', many=True, read_only=True)

    class Meta:
        model = Section
        fields = [
            'id', 'title', 'small_description', 'is_blocked', 'order',
            'created_at', 'updated_at', 'videos', 'missiyalar'
        ]



# -----------------------------
# COURSE SERIALIZER
# -----------------------------
class CourseSerializer(serializers.ModelSerializer):
    # teacher ManyToMany -> nested serializer, many=True
    teacher = UserSerializer(many=True, read_only=True)
    sections = SectionSerializer(source='section_set', many=True, read_only=True)

    class Meta:
        model = Course
        fields = [
            'id', 'title', 'teacher', 'category', 'img', 'author',
            'video', 'is_blocked', 'small_description', 'created_at',
            'updated_at', 'sections'
        ]


class CategorySerializer(serializers.ModelSerializer):
    courses = CourseSerializer(source='course_set', many=True, read_only=True)

    class Meta:
        model = Category
        fields = ['id', 'title', 'img',"courses", 'created_at', 'updated_at']




class CategoryMainSerializer(serializers.ModelSerializer):
    average_rating = serializers.SerializerMethodField()  # 🆕 qo'shildi

    class Meta:
        model = Category
        fields = ['id', 'title', 'img', 'created_at', 'updated_at', 'average_rating']  # 🆕 qo‘shildi

    def get_average_rating(self, obj):
        from intellect.access import visible_courses
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not getattr(user, "is_authenticated", False):
            return 0
        courses = visible_courses(user).filter(category=obj)
        average = VideoRating.objects.filter(video__section__course__in=courses).aggregate(value=Avg("rating"))["value"]
        return round(average, 2) if average is not None else 0


class CourseMainSerializer(serializers.ModelSerializer):
    average_rating = serializers.SerializerMethodField()
    has_certificate = serializers.SerializerMethodField()
    teachers = serializers.SerializerMethodField()  # 🆕 qo‘shildi

    class Meta:
        model = Course
        fields = [
            "id",
            "title",
            "category",
            "img",
            "teachers",  # 🆕 shu yerda
            "author",
            "video",
            "is_blocked",
            "small_description",
            "created_at",
            "updated_at",
            "average_rating",
            "has_certificate"
        ]

    def get_teachers(self, obj):
        return [
            {
                "first_name": teacher.first_name,
                "last_name": teacher.last_name
            }
            for teacher in obj.teacher.all()
        ]

    def get_average_rating(self, obj):
        videos = Video.objects.filter(section__course=obj)
        if not videos.exists():
            return 0

        all_ratings = []
        for video in videos:
            ratings = VideoRating.objects.filter(
                video=video
            ).values_list('rating', flat=True)
            all_ratings.extend(ratings)

        if not all_ratings:
            return 0

        return round(sum(all_ratings) / len(all_ratings), 2)

    def get_has_certificate(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False

        return Certificate.objects.filter(
            user=request.user,
            course=obj
        ).exists()

# -----------------------------zz
# COURSE PROGRESS SERIALIZER
# -----------------------------
class CourseProgressSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    course = CourseSerializer(read_only=True)


    class Meta:
        model = CourseProgress
        fields = ['id', 'user', 'course', 'progress_percent', 'is_completed', 'completed_at']


# -----------------------------
# SECTION PROGRESS SERIALIZER
# -----------------------------
class SectionProgressSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    section = SectionSerializer(read_only=True)

    class Meta:
        model = SectionProgress
        fields = ['id', 'user', 'section', 'is_completed', 'completed_at']


class VideoProgressSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    video = VideoSerializer(read_only=True)

    class Meta:
        model = VideoProgress
        fields = ['id', 'user', 'video', 'is_completed', 'completed_at']
        read_only_fields = ['user', 'video']

    def create(self, validated_data):
        # Avtomatik user ni qo'shish
        validated_data['user'] = self.context['request'].user
        return super().create(validated_data)

# serializers.py ga qo'shimcha

from django.utils import timezone


class VideoAccessSerializer(serializers.Serializer):
    """Video'ga kirish huquqini tekshirish uchun"""
    has_access = serializers.BooleanField()
    message = serializers.CharField()
    next_video_id = serializers.IntegerField(required=False)



from django.db.models import Avg

class VideosSerializer(serializers.ModelSerializer):
    resources = serializers.SerializerMethodField()
    video_file = serializers.SerializerMethodField()
    is_accessible = serializers.SerializerMethodField()
    user_progress = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    user_rating = serializers.SerializerMethodField()
    views_count = serializers.SerializerMethodField()
    requires_face_verification = serializers.SerializerMethodField()
    is_face_verified = serializers.SerializerMethodField()
    face_verification_expires_at = serializers.SerializerMethodField()

    class Meta:
        model = Video
        fields = [
            'id',
            'title',
            'video_file',
            'resources',
            'section',
            'small_description',
            'order',
            'is_accessible',
            'user_progress',
            'user_rating',
            'average_rating',
            'views_count',
            'requires_face_verification',
            'is_face_verified',
            'face_verification_expires_at',
            'created_at',
            'updated_at'
        ]

    def get_resources(self, obj):
        from .lesson_resources import LessonResourceSerializer
        request = self.context.get("request")
        if not request or not self.get_is_accessible(obj):
            return []
        from intellect.materials import can_read_material
        resources = [item for item in obj.resources.all() if not hasattr(item, "publication") or can_read_material(request.user, item)]
        return LessonResourceSerializer(resources, many=True, context=self.context).data

    def _face_status(self, obj):
        status_map = self.context.get("video_face_status_map")
        if status_map is not None and obj.id in status_map:
            return status_map[obj.id]
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if not request or not user or not user.is_authenticated:
            return {
                "requires_face_verification": False,
                "is_face_verified": False,
                "verified_until": None,
            }
        return build_face_verification_status(user, "video", obj.id)

    def get_user_rating(self, obj):
        rating_map = self.context.get("video_user_rating_map")
        if rating_map is not None:
            return rating_map.get(obj.id)
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None

        rating = VideoRating.objects.filter(
            video=obj,
            user=request.user
        ).first()

        return rating.rating if rating else None

    def get_video_file(self, obj):
        if not obj.video_file:
            return None
        if getattr(settings, "DEMO_MODE", False) and not obj.video_file.storage.exists(obj.video_file.name):
            return None

        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None
        if not obj.check_video_access(request.user):
            return None

        return request.build_absolute_uri(obj.video_file.url)

    def get_is_accessible(self, obj):
        access_map = self.context.get("video_access_map")
        if access_map is not None and obj.id in access_map:
            return bool(access_map[obj.id])
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return obj.check_video_access(request.user)

    def get_user_progress(self, obj):
        progress_map = self.context.get("video_progress_map")
        if progress_map is not None:
            progress = progress_map.get(obj.id)
            if not progress:
                return {
                    'is_completed': False,
                    'completed_at': None
                }
            return {
                'is_completed': progress.is_completed,
                'completed_at': progress.completed_at
            }
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return {
                'is_completed': False,
                'completed_at': None
            }

        progress = VideoProgress.objects.filter(
            user=request.user,
            video=obj
        ).first()

        if not progress:
            return {
                'is_completed': False,
                'completed_at': None
            }

        return {
            'is_completed': progress.is_completed,
            'completed_at': progress.completed_at
        }

    def get_average_rating(self, obj):
        average_rating_map = self.context.get("video_average_rating_map")
        if average_rating_map is not None:
            return average_rating_map.get(obj.id, 0)
        avg = VideoRating.objects.filter(video=obj).aggregate(avg_rating=Avg('rating'))['avg_rating']
        if avg is None:
            return 0
        return round(avg, 2)

    def get_views_count(self, obj):
        views_count_map = self.context.get("video_views_count_map")
        if views_count_map is not None:
            return int(views_count_map.get(obj.id, 0))
        if hasattr(obj, 'views_count'):
            return int(obj.views_count or 0)
        return VideoView.objects.filter(video=obj).count()

    def get_requires_face_verification(self, obj):
        return self._face_status(obj)["requires_face_verification"]

    def get_is_face_verified(self, obj):
        return self._face_status(obj)["is_face_verified"]

    def get_face_verification_expires_at(self, obj):
        return self._face_status(obj)["verified_until"]



class SectionWithAccessSerializer(serializers.ModelSerializer):
    videos = serializers.SerializerMethodField()
    is_accessible = serializers.SerializerMethodField()
    total_videos_count = serializers.SerializerMethodField()
    accessible_videos_count = serializers.SerializerMethodField()

    class Meta:
        model = Section
        fields = [
            'id','title','course','small_description','is_blocked','order',
            'is_accessible','videos','accessible_videos_count','total_videos_count',
            'created_at','updated_at'
        ]

    def get_is_accessible(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return obj.check_access(request.user)

    def get_videos(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return []

        videos = list(
            Video.objects.filter(section=obj)
            .select_related("section", "section__course")
            .order_by('order', 'id')
        )
        context = build_video_serializer_context(videos, request=request, base_context={'request': request})
        return VideosSerializer(videos, many=True, context=context).data

    def get_total_videos_count(self, obj):
        return Video.objects.filter(section=obj).count()

    def get_accessible_videos_count(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return 0
        user = request.user
        videos = list(Video.objects.filter(section=obj).order_by('order', 'id'))
        access_map = build_video_access_map(videos, user)
        return sum(1 for video_id, has_access in access_map.items() if has_access)


from django.db.models import Avg

class CourseWithProgressSerializer(serializers.ModelSerializer):
    """Kursni progress bilan birga, videolar o'rtacha rating bilan"""
    sections = serializers.SerializerMethodField()
    total_progress = serializers.SerializerMethodField()
    average_video_rating = serializers.SerializerMethodField()  # 🆕 yangi field
    teacher = UserSerializer(many=True, read_only=True)

    class Meta:
        model = Course
        fields = [
            'id', 'title', 'teacher', 'category', 'img', 'author',
            'video', 'is_blocked', 'small_description', 'sections',
            'total_progress', 'average_video_rating',  # 🆕 qo‘shildi
            'created_at', 'updated_at'
        ]

    def get_sections(self, obj):
        """Kursning bo'limlari"""
        request = self.context.get('request')
        sections = Section.objects.filter(course=obj).order_by('order')

        if request and request.user.is_authenticated:
            serializer = SectionWithAccessSerializer(
                sections,
                many=True,
                context={'request': request}
            )
            return serializer.data
        return []

    def get_total_progress(self, obj):
        """Kurs bo'yicha umumiy progress"""
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            try:
                progress = CourseProgress.objects.get(
                    user=request.user,
                    course=obj
                )
                return progress.progress_percent
            except CourseProgress.DoesNotExist:
                return 0
        return 0

    def get_average_video_rating(self, obj):
        """Kursdagi barcha videolarning o'rtacha ratingini hisoblash"""
        videos = Video.objects.filter(section__course=obj)
        # related_name bo‘yicha to‘g‘riladik
        avg = videos.aggregate(avg_rating=Avg('ratings__rating'))['avg_rating']
        if avg is None:
            return 0
        return round(avg, 2)



class CategoryWithCoursesSerializer(serializers.ModelSerializer):
    """Kategoriya va kurslari"""
    courses = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            'id', 'title', 'img', 'courses', 'created_at', 'updated_at'
        ]

    def get_courses(self, obj):
        request = self.context.get('request')
        from intellect.access import visible_courses
        courses = visible_courses(getattr(request, "user", None)).filter(category=obj)

        serializer = CourseWithProgressSerializer(
            courses,
            many=True,
            context={'request': request}
        )
        return serializer.data

# =========================
# Question Serializer
# =========================
class QuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Question
        fields = ['id', 'question', 'option1', 'option2', 'option3', 'option4']  # correct_answer YO'Q

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        rep['options'] = [
            {'value': '1', 'text': rep['option1']},
            {'value': '2', 'text': rep['option2']},
            {'value': '3', 'text': rep['option3']},
            {'value': '4', 'text': rep['option4']},
        ]
        return rep

from django.db.models import Case, When, IntegerField
from django.utils import timezone
from main_video.models import QuizSession

from django.db.models import Avg, Case, When, IntegerField
from main_video.models import QuizSession

class QuizSerializer(serializers.ModelSerializer):
    questions = serializers.SerializerMethodField()
    questions_count = serializers.IntegerField(read_only=True)
    actual_questions_count = serializers.SerializerMethodField()
    is_accessible = serializers.SerializerMethodField()
    user_result = serializers.SerializerMethodField()
    user_best_result = serializers.SerializerMethodField()
    attempts_count = serializers.SerializerMethodField()
    requires_face_verification = serializers.SerializerMethodField()
    is_face_verified = serializers.SerializerMethodField()
    face_verification_expires_at = serializers.SerializerMethodField()

    class Meta:
        model = Quiz
        fields = [
            'id', 'section', 'is_blocked', 'time_limit', 'pass_percent',
            'questions_count', 'actual_questions_count',
            'questions', 'is_accessible', 'user_result', 'user_best_result', 'attempts_count',
            'requires_face_verification', 'is_face_verified', 'face_verification_expires_at'
        ]

    def _is_preview_mode(self):
        return bool(self.context.get('quiz_preview_mode'))

    def _use_question_bank(self, obj):
        return bool(self.context.get('quiz_question_bank_mode'))

    def _face_status(self, obj):
        status_map = self.context.get("quiz_face_status_map")
        if status_map is not None and obj.id in status_map:
            return status_map[obj.id]
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if not request or not user or not user.is_authenticated:
            return {
                "requires_face_verification": False,
                "is_face_verified": False,
                "verified_until": None,
        }
        return build_face_verification_status(user, "section_quiz", obj.id)

    def _active_session(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None

        if not hasattr(self, "_quiz_session_cache"):
            self._quiz_session_cache = dict(self.context.get("quiz_session_map") or {})

        if obj.id in self._quiz_session_cache:
            return self._quiz_session_cache[obj.id]

        session = QuizSession.objects.get_or_create_active(user=request.user, quiz=obj)
        self._quiz_session_cache[obj.id] = session
        return session

    def get_is_accessible(self, obj):
        access_map = self.context.get("quiz_access_map")
        if access_map is not None and obj.id in access_map:
            return bool(access_map[obj.id])
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        is_accessible, _, _ = obj.get_access_state(request.user)
        return is_accessible

    def get_questions(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return []

        if self._use_question_bank(obj):
            return QuestionSerializer(obj.questions.order_by('id'), many=True).data

        if requires_test_face(request.user, "section_quiz") and not self.context.get("quiz_entry_verified"):
            return []

        if not self.get_is_accessible(obj):
            return []

        session = self._active_session(obj)
        ids = session.question_ids or []
        if not ids:
            return []

        order_case = Case(
            *[When(id=pk, then=pos) for pos, pk in enumerate(ids)],
            output_field=IntegerField()
        )
        qs = obj.questions.filter(id__in=ids).order_by(order_case)
        return QuestionSerializer(qs, many=True).data

    def get_actual_questions_count(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return 0

        if self._use_question_bank(obj):
            return obj.questions.count()

        if requires_test_face(request.user, "section_quiz") and not self.context.get("quiz_entry_verified"):
            return min(obj.questions_count, obj.questions.count())

        if not self.get_is_accessible(obj):
            return 0

        session = self._active_session(obj)
        return len(session.question_ids or [])

    def get_attempts_count(self, obj):
        attempts_count_map = self.context.get("quiz_attempts_count_map")
        if attempts_count_map is not None:
            return attempts_count_map.get(obj.id, 0)
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return 0
        return QuizResult.objects.filter(user=request.user, quiz=obj).count()

    def get_user_result(self, obj):
        result_map = self.context.get("quiz_user_result_map")
        if result_map is not None:
            return result_map.get(obj.id)
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None

        latest = QuizResult.objects.filter(user=request.user, quiz=obj)\
            .order_by('-finished_at', '-created_at').first()
        if not latest:
            return None
        return {
            'id': latest.id,
            'total_questions': latest.total_questions,
            'correct_answers': latest.correct_answers,
            'percent': latest.percent,
            'is_passed': latest.is_passed,
            'started_at': latest.started_at,
            'finished_at': latest.finished_at,
        }

    def get_user_best_result(self, obj):
        best_result_map = self.context.get("quiz_user_best_result_map")
        if best_result_map is not None:
            return best_result_map.get(obj.id)
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None
        best = QuizResult.objects.filter(user=request.user, quiz=obj)\
            .order_by('-percent', '-finished_at').first()
        if not best:
            return None
        return {
            'id': best.id,
            'total_questions': best.total_questions,
            'correct_answers': best.correct_answers,
            'percent': best.percent,
            'is_passed': best.is_passed,
            'started_at': best.started_at,
            'finished_at': best.finished_at,
        }

    def get_requires_face_verification(self, obj):
        return self._face_status(obj)["requires_face_verification"]

    def get_is_face_verified(self, obj):
        return self._face_status(obj)["is_face_verified"]

    def get_face_verification_expires_at(self, obj):
        return self._face_status(obj)["verified_until"]

class QuizSubmitSerializer(serializers.Serializer):
    answers = serializers.ListField(child=serializers.DictField(), allow_empty=False)

    def validate(self, attrs):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            raise serializers.ValidationError("User autentifikatsiya qilinmagan")
        return attrs

    def _legacy_save(self, quiz):
        user = self.context['request'].user
        now = timezone.now()

        if not quiz.section_id:
            raise serializers.ValidationError("Quiz sectionga ulangan emas")

        # quiz access tekshiruv (barcha video ko‘rilgan bo‘lsin)
        total = Video.objects.filter(section=quiz.section).count()
        if total > 0:
            completed = VideoProgress.objects.filter(
                user=user, video__section=quiz.section, is_completed=True
            ).count()
            if completed != total:
                raise serializers.ValidationError("Barcha videolar ko‘rilmagan, quiz ochiq emas")

        # active session bo‘lishi shart (random savollar shu)
        session = QuizSession.objects.filter(
            user=user, quiz=quiz, is_submitted=False
        ).order_by('-created_at').first()

        if not session or not session.question_ids:
            raise serializers.ValidationError("Quiz session topilmadi. Quizni qayta ochib kiring.")

        question_ids = session.question_ids
        total_questions = len(question_ids)

        # answers_map (qid => answer)
        answers_map = {}
        for item in self.validated_data['answers']:
            if 'question_id' not in item or 'answer' not in item:
                raise serializers.ValidationError("Har bir javobda question_id va answer bo‘lishi kerak")
            try:
                qid = int(item['question_id'])
            except (TypeError, ValueError):
                raise serializers.ValidationError("question_id noto‘g‘ri")

            if qid in answers_map:
                raise serializers.ValidationError("Bir savolga 2 marta javob yuborilgan")

            answers_map[qid] = str(item['answer'])

        # faqat sessiondagi savollar qabul qilinadi
        extra = [qid for qid in answers_map.keys() if qid not in question_ids]
        if extra:
            raise serializers.ValidationError("Sessionga kirmaydigan savollar yuborilgan (cheat)")

        # correct_map
        qs = quiz.questions.filter(id__in=question_ids).values_list('id', 'correct_answer')
        correct_map = {qid: str(ca) for qid, ca in qs}

        correct_answers = 0
        for qid in question_ids:
            if answers_map.get(qid) is not None and correct_map.get(qid) == answers_map.get(qid):
                correct_answers += 1
            # agar savol admin tomonidan o'chib ketgan bo'lsa correct_map.get(qid) None bo'ladi -> noto‘g‘ri hisoblanadi

        percent = (correct_answers / total_questions) * 100 if total_questions else 0
        is_passed = percent >= quiz.pass_percent

        # ✅ HAR SAFAR YANGI NATIJA
        result = QuizResult.objects.create(
            user=user,
            quiz=quiz,
            total_questions=total_questions,
            correct_answers=correct_answers,
            percent=percent,
            is_passed=is_passed,
            started_at=session.created_at,
            finished_at=now,
        )

        # session yopiladi
        session.is_submitted = True
        session.submitted_at = now
        session.save(update_fields=['is_submitted', 'submitted_at'])

        # PASS bo‘lsa section complete + course progress update
        if is_passed:
            sp, _ = SectionProgress.objects.get_or_create(user=user, section=quiz.section)
            sp.score_percent = 100
            sp.is_completed = True
            if not sp.completed_at:
                sp.completed_at = now
            sp.save(update_fields=['score_percent', 'is_completed', 'completed_at'])

            course = quiz.section.course
            total_sections = Section.objects.filter(course=course).count()
            completed_sections = SectionProgress.objects.filter(
                user=user,
                section__course=course,
                is_completed=True
            ).count()
            cp_percent = (completed_sections / total_sections) * 100 if total_sections else 0

            CourseProgress.objects.update_or_create(
                user=user,
                course=course,
                defaults={
                    'progress_percent': cp_percent,
                    'is_completed': cp_percent >= 100,
                    'completed_at': now if cp_percent >= 100 else None
                }
            )

            quiz.section.unlock_next_section()
        return result

    def save(self, quiz):
        user = self.context['request'].user
        from intellect.proctoring import guard_legacy_submission
        guard_legacy_submission(user, quiz, "section")
        now = timezone.now()

        is_accessible, reason, _ = quiz.get_access_state(user)
        if not is_accessible:
            raise serializers.ValidationError(reason)

        session = QuizSession.objects.filter(
            user=user, quiz=quiz, is_submitted=False
        ).order_by('-created_at').first()

        if not session or not session.question_ids:
            raise serializers.ValidationError("Quiz session topilmadi. Quizni qayta ochib kiring.")

        assert_test_face_session(user, "section_quiz", quiz.pk, f"section:{session.pk}")

        existing_ids = set(
            quiz.questions.filter(id__in=(session.question_ids or [])).values_list('id', flat=True)
        )
        question_ids = []
        seen_ids = set()
        for qid in session.question_ids or []:
            if qid in existing_ids and qid not in seen_ids:
                question_ids.append(qid)
                seen_ids.add(qid)

        if not question_ids:
            raise serializers.ValidationError("Savollar yangilangan. Quizni qayta ochib kiring.")

        if question_ids != list(session.question_ids or []):
            session.question_ids = question_ids
            session.save(update_fields=['question_ids', 'updated_at'])

        total_questions = len(question_ids)
        answers_map = {}

        for item in self.validated_data['answers']:
            if 'question_id' not in item or 'answer' not in item:
                raise serializers.ValidationError("Har bir javobda question_id va answer bo'lishi kerak")
            try:
                qid = int(item['question_id'])
            except (TypeError, ValueError):
                raise serializers.ValidationError("question_id noto'g'ri")

            if qid in answers_map:
                raise serializers.ValidationError("Bir savolga 2 marta javob yuborilgan")

            answers_map[qid] = str(item['answer'])

        extra = [qid for qid in answers_map.keys() if qid not in question_ids]
        if extra:
            raise serializers.ValidationError("Sessionga kirmaydigan savollar yuborilgan (cheat)")

        qs = quiz.questions.filter(id__in=question_ids).values_list('id', 'correct_answer')
        correct_map = {qid: str(ca) for qid, ca in qs}

        correct_answers = 0
        for qid in question_ids:
            if answers_map.get(qid) is not None and correct_map.get(qid) == answers_map.get(qid):
                correct_answers += 1

        percent = (correct_answers / total_questions) * 100 if total_questions else 0
        is_passed = percent >= quiz.pass_percent

        result = QuizResult.objects.create(
            user=user,
            quiz=quiz,
            total_questions=total_questions,
            correct_answers=correct_answers,
            percent=percent,
            is_passed=is_passed,
            started_at=session.created_at,
            finished_at=now,
        )

        session.is_submitted = True
        session.submitted_at = now
        session.save(update_fields=['is_submitted', 'submitted_at'])

        if is_passed:
            sp, _ = SectionProgress.objects.get_or_create(user=user, section=quiz.section)
            sp.score_percent = 100
            sp.is_completed = True
            if not sp.completed_at:
                sp.completed_at = now
            sp.save(update_fields=['score_percent', 'is_completed', 'completed_at'])

            course = quiz.section.course
            total_sections = Section.objects.filter(course=course).count()
            completed_sections = SectionProgress.objects.filter(
                user=user,
                section__course=course,
                is_completed=True
            ).count()
            cp_percent = (completed_sections / total_sections) * 100 if total_sections else 0

            CourseProgress.objects.update_or_create(
                user=user,
                course=course,
                defaults={
                    'progress_percent': cp_percent,
                    'is_completed': cp_percent >= 100,
                    'completed_at': now if cp_percent >= 100 else None
                }
            )

            quiz.section.unlock_next_section()
        return result

class SectionOneSerializer(serializers.ModelSerializer):
    videos = serializers.SerializerMethodField()
    quiz = serializers.SerializerMethodField()

    category_id = serializers.IntegerField(source='course.category_id', read_only=True)

    class Meta:
        model = Section
        fields = [
            "id",
            "category_id",
            "title",
            "course",
            "order",
            "small_description",
            "is_blocked",
            "videos",
            "quiz",
        ]

    def get_videos(self, obj):
        request = self.context.get('request')
        videos = list(
            Video.objects.filter(section_id=obj.id)
            .select_related("section", "section__course")
            .order_by('order', 'id')
        )
        context = build_video_serializer_context(videos, request=request, base_context={'request': request})
        return VideosSerializer(videos, many=True, context=context).data

    def get_quiz(self, obj):
        request = self.context.get('request')
        quiz = Quiz.objects.filter(section_id=obj.id).first()
        if quiz:
            serializer = QuizSerializer(
                quiz,
                context=build_quiz_serializer_context([quiz], request=request, base_context={'request': request}),
            )
            return serializer.data
        return None



class VazifaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vazifa_bajarish
        fields = ['id', 'missiya', "user",'description', 'file', 'is_approved', 'score']


# ----------------------------
# CERTIFICATE SERIALIZERS
# ----------------------------
class CertificateTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CertificateType
        fields = ["id", "title", "created_at", "updated_at"]

class CertificateSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(queryset=Users.objects.all(), required=False)
    course = serializers.PrimaryKeyRelatedField(queryset=Course.objects.all(), required=False, allow_null=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
    certificate_type = serializers.PrimaryKeyRelatedField(
        queryset=CertificateType.objects.all(),
        required=False,
        allow_null=True,
    )
    user_id = serializers.PrimaryKeyRelatedField(
        source="user",
        queryset=Users.objects.all(),
        required=False,
        allow_null=True,
        write_only=True,
    )
    course_id = serializers.PrimaryKeyRelatedField(
        source="course",
        queryset=Course.objects.all(),
        required=False,
        allow_null=True,
        write_only=True,
    )
    certificate_type_id = serializers.PrimaryKeyRelatedField(
        source="certificate_type",
        queryset=CertificateType.objects.all(),
        required=False,
        allow_null=True,
        write_only=True,
    )
    file = serializers.FileField(source="pdf", required=False, allow_null=True, write_only=True)

    student_name = serializers.ReadOnlyField()
    student_hemis_id = serializers.CharField(source="user.hemis_id", read_only=True)
    student_first_name = serializers.CharField(source="user.first_name", read_only=True)
    student_last_name = serializers.CharField(source="user.last_name", read_only=True)
    student_third_name = serializers.CharField(source="user.third_name", read_only=True)
    student_group = serializers.SerializerMethodField(read_only=True)
    student_image = serializers.SerializerMethodField(read_only=True)
    course_title = serializers.CharField(source="course.title", read_only=True)
    category_title = serializers.CharField(source="category.title", read_only=True)
    certificate_type_title = serializers.CharField(source="certificate_type.title", read_only=True)
    teacher_names = serializers.SerializerMethodField(read_only=True)
    serial_number = serializers.SerializerMethodField(read_only=True)
    has_pdf = serializers.SerializerMethodField(read_only=True)
    pdf_url = serializers.SerializerMethodField(read_only=True)
    has_file = serializers.SerializerMethodField(read_only=True)
    file_url = serializers.SerializerMethodField(read_only=True)
    qr_code_url = serializers.SerializerMethodField(read_only=True)
    public_certificate_url = serializers.SerializerMethodField(read_only=True)
    public_file_url = serializers.SerializerMethodField(read_only=True)
    qr_payload_url = serializers.SerializerMethodField(read_only=True)
    download_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Certificate
        validators = []
        fields = [
            "id",
            "user",
            "user_id",
            "course",
            "course_id",
            "category",
            "certificate_type",
            "certificate_type_id",
            "soha",
            "qayerdan_oldi",
            "qachon_oldi",
            "nima_uchun_oldi",
            "pdf",
            "file",
            "student_name",
            "student_hemis_id",
            "student_first_name",
            "student_last_name",
            "student_third_name",
            "student_group",
            "student_image",
            "course_title",
            "category_title",
            "certificate_type_title",
            "teacher_names",
            "public_token",
            "serial_number",
            "has_pdf",
            "pdf_url",
            "has_file",
            "file_url",
            "qr_code_url",
            "public_certificate_url",
            "public_file_url",
            "qr_payload_url",
            "download_url",
            "completed_at",
            "created_at",
        ]
        read_only_fields = ["public_token", "completed_at", "created_at"]

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
        if "file" not in data and "pdf" in data:
            data["file"] = data.get("pdf")
        return super().to_internal_value(data)

    def validate(self, attrs):
        request = self.context.get("request")
        instance = getattr(self, "instance", None)

        if request and getattr(request.user, "is_authenticated", False) and request.user.role != "admin":
            attrs["user"] = instance.user if instance else request.user

        user = attrs.get("user") or (instance.user if instance else None)
        course = attrs.get("course") if "course" in attrs else (instance.course if instance else None)
        category = attrs.get("category") if "category" in attrs else (instance.category if instance else None)

        if course and category is None:
            attrs["category"] = course.category

        if course and user:
            duplicate_qs = Certificate.objects.filter(user=user, course=course)
            if instance is not None:
                duplicate_qs = duplicate_qs.exclude(pk=instance.pk)
            if duplicate_qs.exists():
                raise serializers.ValidationError({"course": "Bu user uchun ushbu kurs sertifikati allaqachon mavjud."})

        return attrs

    def create(self, validated_data):
        pdf_file = validated_data.pop("pdf", None)
        try:
            certificate = super().create(validated_data)
            if pdf_file is not None:
                save_certificate_file(certificate, pdf_file)
            return certificate
        except certificate_services.CertificateUploadError as exc:
            raise serializers.ValidationError({"file": str(exc)})

    def update(self, instance, validated_data):
        pdf_file = validated_data.pop("pdf", None)
        try:
            certificate = super().update(instance, validated_data)
            if pdf_file is not None:
                save_certificate_file(certificate, pdf_file)
            return certificate
        except certificate_services.CertificateUploadError as exc:
            raise serializers.ValidationError({"file": str(exc)})

    def get_teacher_names(self, obj):
        if not obj.course:
            return ""
        teachers = obj.course.teacher.all()
        return ", ".join([f"{teacher.first_name} {teacher.last_name}" for teacher in teachers])

    def get_student_group(self, obj):
        return obj.user.group.name if obj.user and obj.user.group else None

    def get_student_image(self, obj):
        image_url = getattr(obj.user, "image", None)
        if not image_url:
            return None
        request = self.context.get("request")
        if request and image_url.startswith("/"):
            return request.build_absolute_uri(image_url)
        return image_url

    def get_serial_number(self, obj):
        return certificate_serial_number(obj)

    def get_has_pdf(self, obj):
        return has_uploaded_certificate_file(obj)

    def get_has_file(self, obj):
        return has_uploaded_certificate_file(obj)

    def _absolute_file_url(self, field_file):
        if not field_file:
            return None
        try:
            url = field_file.url
        except ValueError:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(url)
        return url

    def get_pdf_url(self, obj):
        return self._absolute_file_url(obj.pdf)

    def get_file_url(self, obj):
        return self._absolute_file_url(obj.pdf)

    def get_qr_code_url(self, obj):
        return self._absolute_file_url(obj.qr_code_image)

    def get_public_certificate_url(self, obj):
        return build_certificate_public_url(obj, request=self.context.get("request"))

    def get_public_file_url(self, obj):
        return build_certificate_public_file_url(obj, request=self.context.get("request"))

    def get_qr_payload_url(self, obj):
        return build_certificate_qr_payload_url(obj, request=self.context.get("request"))

    def get_download_url(self, obj):
        if not has_uploaded_certificate_file(obj):
            return None
        return self.get_public_file_url(obj)


class CertificatePublicSerializer(CertificateSerializer):
    class Meta(CertificateSerializer.Meta):
        fields = [
            "id",
            "student_name",
            "student_hemis_id",
            "student_first_name",
            "student_last_name",
            "student_third_name",
            "student_group",
            "student_image",
            "course_title",
            "category_title",
            "certificate_type_title",
            "teacher_names",
            "soha",
            "qayerdan_oldi",
            "qachon_oldi",
            "nima_uchun_oldi",
            "public_token",
            "serial_number",
            "has_pdf",
            "pdf_url",
            "has_file",
            "file_url",
            "qr_code_url",
            "public_certificate_url",
            "public_file_url",
            "qr_payload_url",
            "download_url",
            "completed_at",
            "created_at",
        ]


class CertificateGenerateSerializer(serializers.Serializer):
    course_id = serializers.IntegerField()

    def validate(self, data):
        user = self.context['request'].user
        course_id = data['course_id']

        # Course tekshirish
        try:
            course = Course.objects.get(id=course_id)
        except Course.DoesNotExist:
            raise serializers.ValidationError("Course topilmadi")

        # Kurs progressini tekshirish (100% bo'lishi kerak)
        try:
            course_progress = CourseProgress.objects.get(
                user=user,
                course=course
            )
            if course_progress.progress_percent < 100:
                raise serializers.ValidationError("Kursni tugatmadingiz")
        except CourseProgress.DoesNotExist:
            raise serializers.ValidationError("Kursni boshlaganingiz yo'q")

        # Sertifikat allaqachon mavjudligini tekshirish
        if Certificate.objects.filter(user=user, course=course).exists():
            raise serializers.ValidationError("Siz allaqachon bu kurs uchun sertifikat olgansiz")

        data['user'] = user
        data['course'] = course
        return data

    def create(self, validated_data):
        user = validated_data['user']
        course = validated_data['course']

        # Course progress orqali tugatilgan vaqtni olish
        try:
            course_progress = CourseProgress.objects.get(user=user, course=course)
            completed_at = course_progress.completed_at or timezone.now()
        except CourseProgress.DoesNotExist:
            completed_at = timezone.now()

        certificate = Certificate.objects.create(
            user=user,
            course=course,
            category=course.category,
            completed_at=completed_at
        )
        return certificate











from rest_framework import serializers
from django.utils import timezone

from .models import (
    CategoryQuiz, CategoryQuizQuestion, CategoryQuizAttempt, CategoryQuizGrant
)
from .models import Users, Group, Category  # sizning app ichida bo'lsa


class SimpleCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "title"]


class SimpleTeacherSerializer(serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = ["id", "hemis_id", "first_name", "last_name", "role"]


class SimpleGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ["id", "name"]


class CategoryQuizReadSerializer(serializers.ModelSerializer):
    category = SimpleCategorySerializer(read_only=True)
    teacher = SimpleTeacherSerializer(read_only=True)

    can_start = serializers.SerializerMethodField()
    blocked_reason = serializers.SerializerMethodField()
    attempts_used = serializers.SerializerMethodField()
    max_attempts = serializers.SerializerMethodField()
    remaining_attempts = serializers.SerializerMethodField()
    requires_face_verification = serializers.SerializerMethodField()
    is_face_verified = serializers.SerializerMethodField()
    face_verification_expires_at = serializers.SerializerMethodField()

    class Meta:
        model = CategoryQuiz
        fields = [
            "id","title","category","teacher",
            "is_blocked","access_mode",
            "available_from","available_until",
            "pass_percent","time_limit_minutes","questions_count",
            "attempts_used","max_attempts","remaining_attempts",
            "can_start","blocked_reason",
            "requires_face_verification","is_face_verified","face_verification_expires_at",
            "created_at","updated_at"
        ]

    def _meta(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False, "Auth required", {}
        can, reason, meta = obj.can_start(request.user, now=timezone.now())
        return can, reason, meta

    def _face_status(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not request or not user or not user.is_authenticated:
            return {
                "requires_face_verification": False,
                "is_face_verified": False,
                "verified_until": None,
            }
        return build_face_verification_status(user, "category_quiz", obj.id)

    def get_can_start(self, obj):
        can, _, _ = self._meta(obj)
        return can

    def get_blocked_reason(self, obj):
        can, reason, _ = self._meta(obj)
        return None if can else reason

    def get_attempts_used(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        return obj.attempts_used(request.user)

    def get_max_attempts(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        return obj.effective_max_attempts(request.user)

    def get_remaining_attempts(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        max_a = obj.effective_max_attempts(request.user)
        used = obj.attempts_used(request.user)
        return max(0, max_a - used)

    def get_requires_face_verification(self, obj):
        return self._face_status(obj)["requires_face_verification"]

    def get_is_face_verified(self, obj):
        return self._face_status(obj)["is_face_verified"]

    def get_face_verification_expires_at(self, obj):
        return self._face_status(obj)["verified_until"]


class CategoryQuizWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoryQuiz
        fields = [
            "id","title","category","teacher",
            "is_blocked","access_mode",
            "available_from","available_until",
            "pass_percent","time_limit_minutes","questions_count",
            "max_attempts_per_user"
        ]

    def validate(self, attrs):
        a_from = attrs.get("available_from", getattr(self.instance, "available_from", None))
        a_until = attrs.get("available_until", getattr(self.instance, "available_until", None))
        if a_from and a_until and a_until <= a_from:
            raise serializers.ValidationError({"available_until": "available_until > available_from bo‘lishi kerak"})

        pass_percent = attrs.get("pass_percent", getattr(self.instance, "pass_percent", 60))
        if not (1 <= pass_percent <= 100):
            raise serializers.ValidationError({"pass_percent": "1..100 bo‘lishi kerak"})

        qcount = attrs.get("questions_count", getattr(self.instance, "questions_count", 10))
        if qcount <= 0:
            raise serializers.ValidationError({"questions_count": "0 dan katta bo‘lishi kerak"})

        t = attrs.get("time_limit_minutes", getattr(self.instance, "time_limit_minutes", 20))
        if t <= 0:
            raise serializers.ValidationError({"time_limit_minutes": "0 dan katta bo‘lishi kerak"})

        m = attrs.get("max_attempts_per_user", getattr(self.instance, "max_attempts_per_user", 1))
        if m <= 0:
            raise serializers.ValidationError({"max_attempts_per_user": "1 dan kichik bo‘lmasin"})

        return attrs


class CategoryQuizQuestionWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoryQuizQuestion
        fields = [
            "id","quiz","question",
            "option1","option2","option3","option4",
            "correct_answer","created_at"
        ]
        read_only_fields = ["created_at"]


class CategoryQuizQuestionPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoryQuizQuestion
        fields = ["id","question","option1","option2","option3","option4"]

    def to_representation(self, instance):
        rep = super().to_representation(instance)
        rep["options"] = [
            {"value":"1","text": rep.pop("option1")},
            {"value":"2","text": rep.pop("option2")},
            {"value":"3","text": rep.pop("option3")},
            {"value":"4","text": rep.pop("option4")},
        ]
        return rep


class CategoryQuizSubmitSerializer(serializers.Serializer):
    answers = serializers.ListField(child=serializers.DictField(), allow_empty=False)

    def validate(self, attrs):
        seen = set()
        for it in attrs.get("answers") or []:
            if "question_id" not in it or "answer" not in it:
                raise serializers.ValidationError("Har bir javobda question_id va answer bo‘lishi kerak")

            try:
                qid = int(it["question_id"])
            except Exception:
                raise serializers.ValidationError("question_id noto‘g‘ri")

            ans = str(it["answer"])
            if ans not in ["1","2","3","4"]:
                raise serializers.ValidationError("answer faqat 1..4 bo‘lishi kerak")

            if qid in seen:
                raise serializers.ValidationError("Bir savolga 2 marta javob yuborilgan")
            seen.add(qid)

        return attrs


class AttemptUserSerializer(serializers.ModelSerializer):
    group = SimpleGroupSerializer(read_only=True)

    class Meta:
        model = Users
        fields = ["id","hemis_id","first_name","last_name","group"]


class CategoryQuizAttemptSerializer(serializers.ModelSerializer):
    user = AttemptUserSerializer(read_only=True)

    class Meta:
        model = CategoryQuizAttempt
        fields = [
            "id","user",
            "total_questions","correct_answers","percent","is_passed",
            "time_exceeded",
            "started_at","finished_at","created_at"
        ]


class QuizResultHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = QuizResult
        fields = [
            "id",
            "total_questions",
            "correct_answers",
            "percent",
            "is_passed",
            "started_at",
            "finished_at",
            "created_at",
        ]


class CategoryQuizAttemptHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoryQuizAttempt
        fields = [
            "id",
            "total_questions",
            "correct_answers",
            "percent",
            "is_passed",
            "time_exceeded",
            "started_at",
            "finished_at",
            "created_at",
        ]


class CategoryQuizGrantSerializer(serializers.ModelSerializer):
    user = SimpleTeacherSerializer(read_only=True)
    group = SimpleGroupSerializer(read_only=True)

    class Meta:
        model = CategoryQuizGrant
        fields = ["id","quiz","user","group","is_enabled","max_attempts","created_by","created_at","updated_at"]
        read_only_fields = ["created_by","created_at","updated_at"]

class StudentPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = [
            "id",
            "first_name",
            "last_name",
            "third_name",
            "group",
            "kurs",
            "avg_mark",
            "image",
        ]
class CourseStatisticsSerializer(serializers.ModelSerializer):
    total_sections = serializers.SerializerMethodField()
    total_videos = serializers.SerializerMethodField()
    total_students = serializers.SerializerMethodField()
    completed_students = serializers.SerializerMethodField()
    in_progress_students = serializers.SerializerMethodField()
    completion_percent = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = [
            "id",
            "title",
            "total_sections",
            "total_videos",
            "total_students",
            "completed_students",
            "in_progress_students",
            "completion_percent",
        ]

    def get_total_sections(self, obj):
        return obj.sections.count()

    def get_total_videos(self, obj):
        return Video.objects.filter(section__course=obj).count()

    def get_total_students(self, obj):
        return CourseProgress.objects.filter(course=obj).values("user").distinct().count()

    def get_completed_students(self, obj):
        return CourseProgress.objects.filter(course=obj, is_completed=True).count()

    def get_in_progress_students(self, obj):
        return CourseProgress.objects.filter(
            course=obj,
            progress_percent__gt=0,
            is_completed=False
        ).count()

    def get_completion_percent(self, obj):
        total = CourseProgress.objects.filter(course=obj).values("user").distinct().count()
        if total == 0:
            return 0
        completed = CourseProgress.objects.filter(course=obj, is_completed=True).count()
        return round((completed / total) * 100, 2)


class StudentSerializer(StudentPublicSerializer):
    class Meta(StudentPublicSerializer.Meta):
        fields = [
            "id",
            "hemis_id",
            "first_name",
            "last_name",
            "third_name",
            "group",
            "kurs",
            "avg_mark",
            "image",
        ]

class ElonsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Elons
        fields = "__all__"
