import math


MAX_LIVE_QUIZ_SCORE = 1000


def calculate_live_quiz_score(*, total_time_seconds, remaining_time_seconds, is_correct):
    if not is_correct:
        return 0

    total = max(int(total_time_seconds or 0), 0)
    remaining = max(float(remaining_time_seconds or 0), 0.0)
    if total <= 0:
        return 0

    bounded_remaining = min(remaining, total)
    raw_score = MAX_LIVE_QUIZ_SCORE * (bounded_remaining / total)
    return int(math.ceil(raw_score))

