from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.url import normalize_database_url


engine = create_engine(
    normalize_database_url(settings.DATABASE_URL), pool_size=10, max_overflow=20, pool_pre_ping=True
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
        # A route may already have committed and closed the session (AI routes).
        if db.is_active:
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
