import copy
import random
import time
from typing import Any, Dict, Optional

from django.conf import settings
from django.core.cache import caches
from django.utils import timezone

from live_quiz.models import LiveQuiz
from live_quiz.services.scoring import calculate_live_quiz_score
from live_quiz.services.stats import build_stats_snapshot, record_participant_join, record_session_launched


LIVE_QUIZ_SESSION_TTL_SECONDS = 4 * 60 * 60
LIVE_QUIZ_FINISHED_TTL_SECONDS = 15 * 60
LIVE_QUIZ_STATS_GROUP = "live_quiz_stats"
LIVE_QUIZ_REGISTRY_KEY = "live_quiz:active_sessions"
LIVE_QUIZ_QUIZ_CODES_KEY_PREFIX = "live_quiz:quiz_codes:"

SESSION_STATUS_LOBBY = "lobby"
SESSION_STATUS_QUESTION = "question"
SESSION_STATUS_LEADERBOARD = "leaderboard"
SESSION_STATUS_FINISHED = "finished"


class LiveQuizStateError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def live_quiz_session_group_name(code):
    return f"live_quiz_session_{code}"


def _get_cache(alias):
    try:
        return caches[alias]
    except Exception:
        return caches["default"]


def _cache_get(key, default=None):
    live_cache = _get_cache("live_quiz")
    try:
        value = live_cache.get(key, default)
        if value is not None:
            return value
    except Exception:
        pass
    return _get_cache("default").get(key, default)


def _cache_set(key, value, timeout):
    live_cache = _get_cache("live_quiz")
    try:
        live_cache.set(key, value, timeout=timeout)
        return
    except Exception:
        _get_cache("default").set(key, value, timeout=timeout)


def _cache_delete(key):
    for alias in ("live_quiz", "default"):
        try:
            _get_cache(alias).delete(key)
        except Exception:
            continue


def _cache_touch(key, timeout):
    for alias in ("live_quiz", "default"):
        cache = _get_cache(alias)
        try:
            if cache.touch(key, timeout=timeout):
                return
        except Exception:
            continue


def _session_key(code):
    return f"live_quiz:session:{code}"


def _quiz_codes_key(quiz_id):
    return f"{LIVE_QUIZ_QUIZ_CODES_KEY_PREFIX}{quiz_id}"


def _now():
    return timezone.now()


def _now_iso():
    return _now().isoformat()


def _now_ts():
    return time.time()


def _emit_group_message(group_name, message_type, payload):
    if not getattr(settings, "WEBSOCKETS_ENABLED", False):
        return

    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    async_to_sync(channel_layer.group_send)(
        group_name,
        {
            "type": "live.quiz.message",
            "message_type": message_type,
            "payload": payload,
        },
    )


def emit_live_quiz_stats_update():
    _emit_group_message(
        LIVE_QUIZ_STATS_GROUP,
        "live_quiz.stats",
        build_stats_snapshot(active_sessions=active_sessions_count()),
    )


def _question_public_payload(question):
    return {
        "id": question["id"],
        "text": question["text"],
        "order": question["order"],
        "time_limit_seconds": question["time_limit_seconds"],
        "image_url": question.get("image_url"),
        "max_score": question["max_score"],
        "choices": [
            {
                "id": choice["id"],
                "text": choice["text"],
                "order": choice["order"],
            }
            for choice in question["choices"]
        ],
    }


def _question_answer_summary(session):
    idx = session.get("current_question_index", -1)
    questions = session.get("questions") or []
    if idx < 0 or idx >= len(questions):
        return None

    question = questions[idx]
    answer_map = (session.get("answers") or {}).get(str(question["id"]), {})
    participants = [
        item
        for item in (session.get("participants") or {}).values()
        if not item.get("is_teacher")
    ]
    correct_count = sum(1 for answer in answer_map.values() if answer.get("is_correct"))
    return {
        "question_id": question["id"],
        "answers_received": len(answer_map),
        "correct_answers": correct_count,
        "unanswered": max(len(participants) - len(answer_map), 0),
    }


def _sorted_leaderboard(participants):
    rows = [
        {
            "user_id": participant["user_id"],
            "display_name": participant["display_name"],
            "score": participant["score"],
            "joined_at": participant["joined_at"],
        }
        for participant in participants.values()
        if not participant.get("is_teacher")
    ]
    rows.sort(key=lambda item: (-item["score"], item["joined_at"], item["user_id"]))
    return rows


def _active_registry():
    registry = _cache_get(LIVE_QUIZ_REGISTRY_KEY, {})
    return registry if isinstance(registry, dict) else {}


def _save_registry(registry):
    _cache_set(LIVE_QUIZ_REGISTRY_KEY, registry, timeout=LIVE_QUIZ_SESSION_TTL_SECONDS)


def _quiz_session_codes(quiz_id):
    codes = _cache_get(_quiz_codes_key(quiz_id), [])
    return codes if isinstance(codes, list) else []


def _save_quiz_session_codes(quiz_id, codes):
    _cache_set(_quiz_codes_key(quiz_id), codes, timeout=LIVE_QUIZ_SESSION_TTL_SECONDS)


def _register_quiz_session_code(quiz_id, code):
    existing_codes = [item for item in _quiz_session_codes(quiz_id) if item != str(code)]
    existing_codes.append(str(code))
    _save_quiz_session_codes(quiz_id, existing_codes)


def _clear_quiz_sessions_for_quiz(quiz_id):
    codes = _quiz_session_codes(quiz_id)
    for code in codes:
        _cache_delete(_session_key(code))
        _unregister_active_session(code)
    _cache_delete(_quiz_codes_key(quiz_id))


def _register_active_session(session):
    registry = _active_registry()
    registry[str(session["code"])] = {
        "quiz_id": session["quiz_id"],
        "teacher_id": session["teacher_id"],
        "subject_name": session["subject_name"],
        "status": session["status"],
        "updated_at": _now_iso(),
    }
    _save_registry(registry)


def _unregister_active_session(code):
    registry = _active_registry()
    if str(code) in registry:
        registry.pop(str(code), None)
        _save_registry(registry)


def active_sessions_count():
    registry = _active_registry()
    active_codes = []
    for code in list(registry.keys()):
        if _cache_get(_session_key(code)) is None:
            registry.pop(code, None)
            continue
        active_codes.append(code)
    if len(active_codes) != len(registry):
        _save_registry(registry)
    return len(active_codes)


def _load_quiz(quiz_id):
    try:
        return (
            LiveQuiz.objects.select_related("category", "teacher")
            .prefetch_related("questions__choices")
            .get(pk=quiz_id)
        )
    except LiveQuiz.DoesNotExist as exc:
        raise LiveQuizStateError("Live quiz topilmadi.", status_code=404) from exc


def _build_question_templates(quiz):
    questions = []
    for question in quiz.questions.all().order_by("order", "id"):
        choices = list(question.choices.all().order_by("order", "id"))
        if not choices:
            continue
        correct_choice = next((choice for choice in choices if choice.is_correct), None)
        if correct_choice is None:
            continue

        questions.append(
            {
                "id": question.id,
                "text": question.text,
                "order": question.order,
                "time_limit_seconds": question.time_limit_seconds,
                "image_url": question.image.url if question.image else None,
                "max_score": question.max_score,
                "correct_choice_id": correct_choice.id,
                "choices": [
                    {
                        "id": choice.id,
                        "text": choice.text,
                        "order": choice.order,
                    }
                    for choice in choices
                ],
            }
        )
    return questions


def _generate_access_code(excluded_codes=None):
    excluded_codes = {str(item) for item in (excluded_codes or []) if item}
    for _ in range(100):
        code = f"{random.SystemRandom().randint(100000, 999999)}"
        if code not in excluded_codes and _cache_get(_session_key(code)) is None:
            return code
    raise LiveQuizStateError("Unique access code yaratib bo'lmadi.", status_code=503)


def load_live_quiz_session(code) -> Optional[Dict[str, Any]]:
    session = _cache_get(_session_key(str(code)))
    if not session:
        return None
    return copy.deepcopy(session)


def _save_session(session, ttl=LIVE_QUIZ_SESSION_TTL_SECONDS):
    session["leaderboard"] = _sorted_leaderboard(session.get("participants") or {})
    session["last_activity_at"] = _now_iso()
    _cache_set(_session_key(session["code"]), session, timeout=ttl)
    if session["status"] == SESSION_STATUS_FINISHED:
        _unregister_active_session(session["code"])
    else:
        _register_active_session(session)
    return session


def _require_session(code):
    session = load_live_quiz_session(code)
    if not session:
        raise LiveQuizStateError("Live quiz session topilmadi yoki muddati tugagan.", status_code=404)
    return session


def _current_question(session):
    idx = session.get("current_question_index", -1)
    questions = session.get("questions") or []
    if idx < 0 or idx >= len(questions):
        return None
    return questions[idx]


def _close_expired_question_if_needed(session):
    if session.get("status") != SESSION_STATUS_QUESTION:
        return session, False

    deadline_at = session.get("current_question_deadline_at")
    if not deadline_at:
        return session, False

    if _now_ts() < float(deadline_at):
        return session, False

    session["status"] = SESSION_STATUS_LEADERBOARD
    session["current_question_started_at"] = None
    session["current_question_deadline_at"] = None
    _save_session(session)
    _emit_group_message(
        live_quiz_session_group_name(session["code"]),
        "session.update",
        build_session_payload(session, viewer_id=None, is_teacher_view=True),
    )
    return session, True


def _start_question(session, index):
    questions = session.get("questions") or []
    if index < 0 or index >= len(questions):
        raise LiveQuizStateError("Savol topilmadi.", status_code=400)

    question = questions[index]
    session["status"] = SESSION_STATUS_QUESTION
    session["current_question_index"] = index
    session["current_question_started_at"] = _now_ts()
    session["current_question_deadline_at"] = _now_ts() + int(question["time_limit_seconds"])
    return session


def _finish_session(session):
    session["status"] = SESSION_STATUS_FINISHED
    session["finished_at"] = _now_iso()
    session["current_question_started_at"] = None
    session["current_question_deadline_at"] = None
    _save_session(session, ttl=LIVE_QUIZ_FINISHED_TTL_SECONDS)
    _emit_group_message(
        live_quiz_session_group_name(session["code"]),
        "session.finished",
        build_session_payload(session, viewer_id=None, is_teacher_view=True),
    )
    emit_live_quiz_stats_update()
    return session


def build_session_payload(session, *, viewer_id=None, is_teacher_view=False):
    session = copy.deepcopy(session)
    session, _ = _close_expired_question_if_needed(session)
    question = _current_question(session)
    participants = session.get("participants") or {}
    me = participants.get(str(viewer_id)) if viewer_id is not None else None

    payload = {
        "code": session["code"],
        "quiz": {
            "id": session["quiz_id"],
            "title": session["quiz_title"],
            "category_id": session["category_id"],
            "subject_name": session["subject_name"],
            "teacher_id": session["teacher_id"],
            "teacher_name": session["teacher_name"],
        },
        "status": session["status"],
        "joined_count": len([p for p in participants.values() if not p.get("is_teacher")]),
        "current_question_index": session["current_question_index"],
        "current_question_number": (session["current_question_index"] + 1) if session["current_question_index"] >= 0 else 0,
        "total_questions": len(session.get("questions") or []),
        "current_question": _question_public_payload(question) if question and session["status"] == SESSION_STATUS_QUESTION else None,
        "leaderboard": session.get("leaderboard", []) if is_teacher_view or session["status"] in {SESSION_STATUS_LEADERBOARD, SESSION_STATUS_FINISHED} else [],
        "started_at": session.get("started_at"),
        "finished_at": session.get("finished_at"),
        "question_summary": _question_answer_summary(session) if session["status"] in {SESSION_STATUS_LEADERBOARD, SESSION_STATUS_FINISHED} else None,
        "me": {
            "user_id": me["user_id"],
            "display_name": me["display_name"],
            "score": me["score"],
            "joined_at": me["joined_at"],
        } if me else None,
    }

    if is_teacher_view:
        payload["participants"] = [
            {
                "user_id": participant["user_id"],
                "display_name": participant["display_name"],
                "score": participant["score"],
                "joined_at": participant["joined_at"],
            }
            for participant in participants.values()
            if not participant.get("is_teacher")
        ]

    return payload


def prepare_live_quiz_session(quiz: LiveQuiz, actor):
    if actor.role not in {"teacher", "admin"}:
        raise LiveQuizStateError("Faqat teacher/admin live quiz tayyorlay oladi.", status_code=403)
    if actor.role == "teacher" and quiz.teacher_id != actor.id:
        raise LiveQuizStateError("Faqat o'z live quiz'ingizni tayyorlay olasiz.", status_code=403)
    if not quiz.is_active:
        raise LiveQuizStateError("Nofaol live quiz tayyorlab bo'lmaydi.", status_code=400)

    quiz = _load_quiz(quiz.id)
    questions = _build_question_templates(quiz)
    if not questions:
        raise LiveQuizStateError("Start qilish uchun kamida bitta savol bo'lishi kerak.", status_code=400)

    previous_codes = _quiz_session_codes(quiz.id)
    _clear_quiz_sessions_for_quiz(quiz.id)
    code = _generate_access_code(excluded_codes=previous_codes)
    session = {
        "code": code,
        "quiz_id": quiz.id,
        "quiz_title": quiz.title,
        "category_id": quiz.category_id,
        "subject_name": quiz.category.title,
        "teacher_id": quiz.teacher_id,
        "teacher_name": quiz.teacher.get_full_name().strip() or quiz.teacher.hemis_id,
        "status": SESSION_STATUS_LOBBY,
        "questions": questions,
        "current_question_index": -1,
        "current_question_started_at": None,
        "current_question_deadline_at": None,
        "participants": {},
        "answers": {},
        "leaderboard": [],
        "created_at": _now_iso(),
        "started_at": None,
        "finished_at": None,
        "last_activity_at": _now_iso(),
    }
    _save_session(session)
    _register_quiz_session_code(quiz.id, code)
    emit_live_quiz_stats_update()
    return session


def join_live_quiz_session(*, code, user, display_name=""):
    session = _require_session(code)
    session, _ = _close_expired_question_if_needed(session)

    if session["status"] == SESSION_STATUS_FINISHED:
        raise LiveQuizStateError("Bu live quiz yakunlangan.", status_code=410)
    if user.role == "teacher":
        raise LiveQuizStateError("Teacher live quiz'ga participant sifatida qo'shila olmaydi.", status_code=403)

    participant_key = str(user.id)
    existing = session["participants"].get(participant_key)
    if existing:
        return _save_session(session)

    name = str(display_name or "").strip() or user.get_full_name().strip() or user.hemis_id
    session["participants"][participant_key] = {
        "user_id": user.id,
        "display_name": name,
        "score": 0,
        "joined_at": _now_iso(),
        "is_teacher": False,
    }
    _save_session(session)

    quiz = _load_quiz(session["quiz_id"])
    record_participant_join(quiz)

    payload = build_session_payload(session, viewer_id=user.id)
    _emit_group_message(live_quiz_session_group_name(session["code"]), "session.update", payload)
    emit_live_quiz_stats_update()
    return session


def start_live_quiz_session(*, quiz: LiveQuiz, code, actor):
    session = _require_session(code)
    if actor.role not in {"teacher", "admin"}:
        raise LiveQuizStateError("Faqat teacher/admin start qila oladi.", status_code=403)
    if actor.role == "teacher" and quiz.teacher_id != actor.id:
        raise LiveQuizStateError("Faqat o'z live quiz'ingizni start qila olasiz.", status_code=403)
    if session["quiz_id"] != quiz.id:
        raise LiveQuizStateError("Session boshqa live quiz'ga tegishli.", status_code=400)
    if session["status"] != SESSION_STATUS_LOBBY:
        raise LiveQuizStateError("Session allaqachon boshlangan.", status_code=400)

    session["started_at"] = _now_iso()
    _start_question(session, 0)
    _save_session(session)

    record_session_launched(_load_quiz(session["quiz_id"]))
    payload = build_session_payload(session, is_teacher_view=True)
    _emit_group_message(live_quiz_session_group_name(session["code"]), "session.started", payload)
    emit_live_quiz_stats_update()
    return session


def answer_live_quiz_question(*, code, user, choice_id):
    session = _require_session(code)
    session, _ = _close_expired_question_if_needed(session)
    if session["status"] != SESSION_STATUS_QUESTION:
        raise LiveQuizStateError("Hozir savol yopiq yoki leaderboard ko'rsatilmoqda.", status_code=409)

    participant = session["participants"].get(str(user.id))
    if not participant:
        raise LiveQuizStateError("Avval lobby'ga qo'shiling.", status_code=403)

    question = _current_question(session)
    if not question:
        raise LiveQuizStateError("Aktiv savol topilmadi.", status_code=404)

    question_answers = session["answers"].setdefault(str(question["id"]), {})
    if str(user.id) in question_answers:
        raise LiveQuizStateError("Bu savolga javob allaqachon yuborilgan.", status_code=409)

    deadline_at = session.get("current_question_deadline_at")
    if not deadline_at or _now_ts() > float(deadline_at):
        session, _ = _close_expired_question_if_needed(session)
        raise LiveQuizStateError("Vaqt tugagan.", status_code=409)

    choice_id = int(choice_id)
    choice = next((item for item in question["choices"] if item["id"] == choice_id), None)
    if not choice:
        raise LiveQuizStateError("Tanlangan javob topilmadi.", status_code=400)

    remaining_time = max(float(deadline_at) - _now_ts(), 0)
    is_correct = choice_id == question["correct_choice_id"]
    score = calculate_live_quiz_score(
        total_time_seconds=question["time_limit_seconds"],
        remaining_time_seconds=remaining_time,
        is_correct=is_correct,
    )

    question_answers[str(user.id)] = {
        "choice_id": choice_id,
        "is_correct": is_correct,
        "score": score,
        "answered_at": _now_iso(),
        "remaining_time_seconds": remaining_time,
    }
    participant["score"] += score
    session["participants"][str(user.id)] = participant
    _save_session(session)

    payload = build_session_payload(session, viewer_id=user.id)
    _emit_group_message(live_quiz_session_group_name(session["code"]), "session.update", payload)
    return {
        "is_correct": is_correct,
        "score": score,
        "remaining_time_seconds": remaining_time,
        "session": session,
    }


def advance_live_quiz_session(*, quiz: LiveQuiz, code, actor):
    session = _require_session(code)
    if actor.role not in {"teacher", "admin"}:
        raise LiveQuizStateError("Faqat teacher/admin boshqara oladi.", status_code=403)
    if actor.role == "teacher" and quiz.teacher_id != actor.id:
        raise LiveQuizStateError("Faqat o'z live quiz session'ingizni boshqara olasiz.", status_code=403)
    if session["quiz_id"] != quiz.id:
        raise LiveQuizStateError("Session boshqa live quiz'ga tegishli.", status_code=400)

    session, _ = _close_expired_question_if_needed(session)
    if session["status"] == SESSION_STATUS_LOBBY:
        raise LiveQuizStateError("Avval start bosing.", status_code=400)
    if session["status"] == SESSION_STATUS_FINISHED:
        raise LiveQuizStateError("Session allaqachon yakunlangan.", status_code=400)

    if session["status"] == SESSION_STATUS_QUESTION:
        session["status"] = SESSION_STATUS_LEADERBOARD
        session["current_question_started_at"] = None
        session["current_question_deadline_at"] = None
        _save_session(session)
        _emit_group_message(
            live_quiz_session_group_name(session["code"]),
            "session.update",
            build_session_payload(session, is_teacher_view=True),
        )
        return session

    next_index = session["current_question_index"] + 1
    if next_index >= len(session.get("questions") or []):
        return _finish_session(session)

    _start_question(session, next_index)
    _save_session(session)
    _emit_group_message(
        live_quiz_session_group_name(session["code"]),
        "session.update",
        build_session_payload(session, is_teacher_view=True),
    )
    return session


def find_live_quiz_session(code):
    session = _require_session(code)
    session, _ = _close_expired_question_if_needed(session)
    return session
