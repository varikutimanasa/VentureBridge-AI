"""network: investor and mentor profiles, saves, matches, connections, mentorships, sessions, feedback, messages

Revision ID: 0003_network
Revises: 0002_strategy
Create Date: 2026-01-03 00:00:00
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0003_network"
down_revision = "0002_strategy"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB(astext_type=sa.Text())
STATUSES = "('pending','accepted','declined','withdrawn','ended')"
SECTIONS = "('validation','swot','market','competitors','marketing','business_plan','cost')"


def _base() -> list:
    return [
        sa.Column("id", UUID, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    ]


def _user_fk(name: str, nullable: bool = False, ondelete: str = "CASCADE") -> list:
    return [
        sa.Column(name, UUID, nullable=nullable),
        sa.ForeignKeyConstraint([name], ["users.id"], ondelete=ondelete),
    ]


def _startup_fk() -> list:
    return [
        sa.Column("startup_id", UUID, nullable=False),
        sa.ForeignKeyConstraint(["startup_id"], ["startups.id"], ondelete="CASCADE"),
    ]


def upgrade() -> None:
    op.create_table(
        "investor_profiles",
        *_base(),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("firm_name", sa.String(80), nullable=True),
        sa.Column("bio", sa.String(600), nullable=True),
        sa.Column("industries", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("stages", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("locations", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("business_models", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("ticket_min_inr", sa.BigInteger(), nullable=True),
        sa.Column("ticket_max_inr", sa.BigInteger(), nullable=True),
        sa.Column("risk_preference", sa.String(10), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id"),
        sa.CheckConstraint("ticket_min_inr IS NULL OR ticket_min_inr >= 0", name="ck_investor_ticket_min"),
        sa.CheckConstraint("ticket_max_inr IS NULL OR ticket_max_inr >= 1", name="ck_investor_ticket_max"),
        sa.CheckConstraint(
            "ticket_max_inr IS NULL OR ticket_max_inr >= COALESCE(ticket_min_inr, 0)", name="ck_investor_ticket_order"
        ),
        sa.CheckConstraint("risk_preference IS NULL OR risk_preference IN ('low','medium','high')", name="ck_investor_risk"),
    )
    op.create_table(
        "mentor_profiles",
        *_base(),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("headline", sa.String(100), server_default="", nullable=False),
        sa.Column("bio", sa.String(800), nullable=True),
        sa.Column("specializations", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("industries", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("stages", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("years_experience", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("availability", sa.String(10), server_default="open", nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id"),
        sa.CheckConstraint("years_experience BETWEEN 0 AND 60", name="ck_mentor_years"),
        sa.CheckConstraint("availability IN ('open','limited','closed')", name="ck_mentor_availability"),
    )
    op.create_table(
        "saved_startups",
        *_base(),
        *_user_fk("investor_id"),
        *_startup_fk(),
        sa.UniqueConstraint("investor_id", "startup_id", name="uq_saved_startups_pair"),
    )
    op.create_table(
        "investor_matches",
        *_base(),
        *_user_fk("investor_id"),
        *_startup_fk(),
        sa.Column("match_pct", sa.SmallInteger(), nullable=False),
        sa.Column("breakdown", JSONB, nullable=False),
        sa.Column("computed_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("investor_id", "startup_id", name="uq_investor_matches_pair"),
        sa.CheckConstraint("match_pct BETWEEN 0 AND 100", name="ck_investor_matches_pct"),
    )
    op.create_index("ix_investor_matches_investor_pct", "investor_matches", ["investor_id", sa.text("match_pct DESC")])
    op.create_table(
        "connection_requests",
        *_base(),
        *_startup_fk(),
        *_user_fk("entrepreneur_id"),
        *_user_fk("investor_id"),
        sa.Column("initiated_by", sa.String(15), nullable=False),
        sa.Column("message", sa.String(500), nullable=False),
        sa.Column("status", sa.String(10), server_default="pending", nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("startup_id", "investor_id", name="uq_connection_requests_pair"),
        sa.CheckConstraint(f"status IN {STATUSES}", name="ck_connection_requests_status"),
        sa.CheckConstraint("initiated_by IN ('entrepreneur','investor')", name="ck_connection_requests_initiator"),
    )
    op.create_index("ix_connection_requests_investor_status", "connection_requests", ["investor_id", "status"])
    op.create_index("ix_connection_requests_entrepreneur_status", "connection_requests", ["entrepreneur_id", "status"])
    op.create_table(
        "mentorship_requests",
        *_base(),
        *_startup_fk(),
        *_user_fk("entrepreneur_id"),
        *_user_fk("mentor_id"),
        sa.Column("goal", sa.String(500), nullable=False),
        sa.Column("status", sa.String(10), server_default="pending", nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("startup_id", "mentor_id", name="uq_mentorship_requests_pair"),
        sa.CheckConstraint(f"status IN {STATUSES}", name="ck_mentorship_requests_status"),
    )
    op.create_index("ix_mentorship_requests_mentor_status", "mentorship_requests", ["mentor_id", "status"])
    op.create_index("ix_mentorship_requests_entrepreneur_status", "mentorship_requests", ["entrepreneur_id", "status"])
    op.create_table(
        "mentorship_sessions",
        *_base(),
        sa.Column("mentorship_id", UUID, nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("topic", sa.String(120), nullable=False),
        sa.Column("notes", sa.String(1000), nullable=True),
        sa.Column("status", sa.String(10), server_default="scheduled", nullable=False),
        *_user_fk("created_by_id", nullable=True, ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["mentorship_id"], ["mentorship_requests.id"], ondelete="CASCADE"),
        sa.CheckConstraint("duration_minutes BETWEEN 15 AND 240 AND duration_minutes % 5 = 0", name="ck_sessions_duration"),
        sa.CheckConstraint("status IN ('scheduled','completed','cancelled')", name="ck_sessions_status"),
    )
    op.create_index("ix_mentorship_sessions_mentorship_time", "mentorship_sessions", ["mentorship_id", "scheduled_at"])
    op.create_table(
        "mentor_feedback",
        *_base(),
        *_startup_fk(),
        *_user_fk("mentor_id"),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("section", sa.String(20), nullable=True),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("body", sa.String(2000), nullable=False),
        sa.CheckConstraint("kind IN ('feedback','guidance')", name="ck_mentor_feedback_kind"),
        sa.CheckConstraint(f"section IS NULL OR section IN {SECTIONS}", name="ck_mentor_feedback_section"),
    )
    op.create_index("ix_mentor_feedback_startup", "mentor_feedback", ["startup_id"])
    op.create_table(
        "messages",
        *_base(),
        *_user_fk("sender_id"),
        *_user_fk("recipient_id"),
        sa.Column("body", sa.String(2000), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("sender_id <> recipient_id", name="ck_messages_parties"),
        sa.CheckConstraint("char_length(body) BETWEEN 1 AND 2000", name="ck_messages_body"),
    )
    op.create_index("ix_messages_recipient_read", "messages", ["recipient_id", "read_at"])
    op.create_index("ix_messages_pair_created", "messages", ["sender_id", "recipient_id", "created_at"])


def downgrade() -> None:
    for table in (
        "messages", "mentor_feedback", "mentorship_sessions", "mentorship_requests", "connection_requests",
        "investor_matches", "saved_startups", "mentor_profiles", "investor_profiles",
    ):
        op.drop_table(table)
