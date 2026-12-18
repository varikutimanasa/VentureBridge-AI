"""Message bodies and thread payloads (design section 5.2). The counterpart is {id, full_name, role} only."""

import uuid
from typing import Annotated

from pydantic import AfterValidator, Field

from app.schemas.common import CleanStr, StrictModel
from app.schemas.network import counterpart


def _nonblank(v: str) -> str:
    if not v.strip():
        raise ValueError("Message cannot be blank.")
    return v


class MessageCreate(StrictModel):
    recipient_id: uuid.UUID
    body: Annotated[CleanStr, Field(min_length=1, max_length=2000), AfterValidator(_nonblank)]


def message_out(m, me_id) -> dict:
    return {
        "id": str(m.id), "sender_id": str(m.sender_id), "recipient_id": str(m.recipient_id), "body": m.body,
        "sent_at": m.created_at, "read_at": m.read_at, "mine": m.sender_id == me_id,
    }


def thread_out(other, last, unread: int, state: str) -> dict:
    """ThreadOut: counterpart, last message snippet (first 120 characters), unread count, can_send."""
    return {
        "counterpart": counterpart(other, True),
        "last_message": (
            {"snippet": last.body[:120], "sent_at": last.created_at, "mine": last.sender_id != other.id}
            if last is not None else None
        ),
        "unread_count": unread,
        "state": state,
        "can_send": state == "open",
    }
