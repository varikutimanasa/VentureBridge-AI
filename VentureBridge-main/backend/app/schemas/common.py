import re
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, ConfigDict

_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def clean_text(v: Any) -> Any:
    """Remove ASCII control characters except newline and tab."""
    if isinstance(v, str):
        return _CTRL.sub("", v)
    return v


CleanStr = Annotated[str, AfterValidator(clean_text)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Page(BaseModel):
    items: list
    total: int
