from app.core.errors import ApiError


def ai_bad_output() -> ApiError:
    return ApiError(502, "AI_BAD_OUTPUT", "The AI returned an unusable response. Please try again.")


def ai_upstream() -> ApiError:
    return ApiError(502, "AI_UPSTREAM", "The AI service is unavailable right now. Please try again.")


def ai_timeout() -> ApiError:
    return ApiError(504, "AI_TIMEOUT", "The AI took too long to respond. Please try again.")
