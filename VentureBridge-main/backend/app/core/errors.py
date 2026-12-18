import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("venturebridge")

DEFAULT_CODES = {
    400: "VALIDATION_ERROR",
    401: "NOT_AUTHENTICATED",
    403: "FORBIDDEN_ROLE",
    404: "NOT_FOUND",
    405: "NOT_FOUND",
    409: "CONFLICT",
    413: "VALIDATION_ERROR",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    500: "INTERNAL",
    502: "AI_UPSTREAM",
    504: "AI_TIMEOUT",
}

DEFAULT_MESSAGES = {
    401: "Please sign in to continue.",
    403: "You do not have access to this action.",
    404: "Not found.",
    405: "Not found.",
    409: "Conflict.",
    422: "Some fields are invalid.",
    429: "Too many requests. Please wait and try again.",
    500: "Something went wrong. Please try again.",
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, headers: dict | None = None, details=None):
        self.status = status
        self.code = code
        self.message = message
        self.headers = headers or {}
        self.details = details


def error_body(code: str, message: str, details=None) -> dict:
    err: dict = {"code": code, "message": message}
    if details:
        err["details"] = details
    return {"error": err}


def error_response(status: int, code: str, message: str, headers=None, details=None) -> JSONResponse:
    return JSONResponse(status_code=status, content=error_body(code, message, details), headers=headers)


def not_found() -> ApiError:
    return ApiError(404, "NOT_FOUND", "Not found.")


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError):
        return error_response(exc.status, exc.code, exc.message, exc.headers, exc.details)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        details = []
        for e in exc.errors():
            loc = [str(p) for p in e.get("loc", []) if p not in ("body", "query", "path")]
            details.append({"field": ".".join(loc) or "body", "message": str(e.get("msg", "Invalid value"))})
        return error_response(422, "VALIDATION_ERROR", "Some fields are invalid.", details=details)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        code = DEFAULT_CODES.get(exc.status_code, "INTERNAL")
        msg = exc.detail if isinstance(exc.detail, str) and exc.status_code < 500 else DEFAULT_MESSAGES.get(exc.status_code, "Error.")
        if exc.status_code in (404, 405):
            msg = "Not found."
        return error_response(exc.status_code, code, msg, getattr(exc, "headers", None))

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        log.error("Unhandled error", exc_info=exc)
        return error_response(500, "INTERNAL", DEFAULT_MESSAGES[500])
