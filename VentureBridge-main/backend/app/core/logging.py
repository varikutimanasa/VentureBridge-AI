"""Application logging (design section 4a).

Uvicorn configures only its own loggers, so the application logger 'venturebridge'
(and children such as 'venturebridge.reset') is configured here.
"""

import logging
import sys
from pathlib import Path

from app.core.config import BACKEND_DIR, settings

LOGGER_NAME = "venturebridge"
FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"
LOG_FILE = Path(BACKEND_DIR) / "logs" / "app.log"


def configure_logging() -> logging.Logger:
    """Idempotent: does nothing when handlers are already attached (safe with --reload)."""
    logger = logging.getLogger(LOGGER_NAME)
    if logger.handlers:
        return logger
    logger.setLevel(logging.INFO)
    logger.propagate = False
    formatter = logging.Formatter(FORMAT)

    stream = logging.StreamHandler(sys.stdout)
    stream.setFormatter(formatter)
    logger.addHandler(stream)

    if settings.APP_ENV == "development":
        try:
            LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
            fh = logging.FileHandler(LOG_FILE, encoding="utf-8")
            fh.setFormatter(formatter)
            logger.addHandler(fh)
        except OSError as e:
            logger.warning("Could not open %s (%s). Logging to stdout only.", LOG_FILE, type(e).__name__)
    return logger
