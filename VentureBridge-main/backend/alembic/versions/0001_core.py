"""core: users, tokens, profiles, startups, drafts, validation reports, notifications

Revision ID: 0001_core
Revises:
Create Date: 2026-01-01 00:00:00
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_core"
down_revision = None
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB(astext_type=sa.Text())


def _ts():
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    ]


def _in(col, values):
    return f"{col} IN (" + ",".join(f"'{v}'" for v in values) + ")"


INDUSTRIES = (
    "agriculture", "fintech", "healthtech", "edtech", "ecommerce", "saas", "logistics",
    "cleantech", "food_beverage", "manufacturing", "consumer", "other",
)
BUSINESS_MODELS = ("b2b", "b2c", "b2b2c", "marketplace", "saas", "d2c", "other")
STAGES = ("idea", "prototype", "mvp", "early_revenue", "growth")
LAUNCH_TIMELINES = ("within_3_months", "3_to_6_months", "6_to_12_months", "over_12_months", "already_launched")
VISIBILITIES = ("private", "discoverable")
NOTIFICATION_TYPES = (
    "welcome", "password_changed", "connection_requested", "connection_accepted", "connection_declined", "connection_ended",
    "mentorship_requested", "mentorship_accepted", "mentorship_declined", "mentorship_ended",
    "session_scheduled", "session_cancelled", "session_completed", "message_received", "feedback_received",
    "startup_match",
)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", UUID, nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(80), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
        sa.CheckConstraint("role IN ('entrepreneur','investor','mentor')", name="ck_users_role"),
    )
    op.create_index("ix_users_role", "users", ["role"])

    op.create_table(
        "refresh_tokens",
        sa.Column("id", UUID, nullable=False),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("family_id", UUID, nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("family_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaced_by_id", UUID, nullable=True),
        sa.Column("user_agent", sa.String(200), nullable=True),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["replaced_by_id"], ["refresh_tokens.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_index("ix_refresh_tokens_family_id", "refresh_tokens", ["family_id"])

    op.create_table(
        "password_reset_tokens",
        sa.Column("id", UUID, nullable=False),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_password_reset_tokens_user_id", "password_reset_tokens", ["user_id"])

    op.create_table(
        "entrepreneur_profiles",
        sa.Column("id", UUID, nullable=False),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("headline", sa.String(100), nullable=True),
        sa.Column("bio", sa.String(600), nullable=True),
        sa.Column("location", sa.String(100), nullable=True),
        sa.Column("background", sa.String(500), nullable=True),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )

    op.create_table(
        "startups",
        sa.Column("id", UUID, nullable=False),
        sa.Column("owner_id", UUID, nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("idea", sa.String(2000), nullable=False),
        sa.Column("industry", sa.String(30), nullable=False),
        sa.Column("target_audience", sa.String(500), nullable=False),
        sa.Column("location", sa.String(100), nullable=False),
        sa.Column("business_model", sa.String(20), nullable=False),
        sa.Column("stage", sa.String(20), nullable=False),
        sa.Column("problem", sa.String(1000), nullable=False),
        sa.Column("solution", sa.String(1000), nullable=False),
        sa.Column("unique_value_proposition", sa.String(500), nullable=False),
        sa.Column("revenue_model", sa.String(500), nullable=False),
        sa.Column("budget_inr", sa.BigInteger(), nullable=False),
        sa.Column("funding_needed_inr", sa.BigInteger(), nullable=True),
        sa.Column("team_size", sa.Integer(), nullable=False),
        sa.Column("available_resources", sa.String(1000), nullable=True),
        sa.Column("launch_timeline", sa.String(20), nullable=False),
        sa.Column("evidence_notes", sa.String(1500), nullable=True),
        sa.Column("visibility", sa.String(20), server_default="private", nullable=False),
        sa.Column("shared_sections", JSONB, server_default="[]", nullable=False),
        sa.Column("input_version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("is_demo", sa.Boolean(), server_default="false", nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("owner_id", "name", name="uq_startups_owner_name"),
        sa.CheckConstraint("budget_inr BETWEEN 10000 AND 1000000000", name="ck_startups_budget"),
        sa.CheckConstraint(
            "funding_needed_inr IS NULL OR funding_needed_inr BETWEEN 10000 AND 1000000000", name="ck_startups_funding"
        ),
        sa.CheckConstraint("team_size BETWEEN 1 AND 10000", name="ck_startups_team_size"),
        sa.CheckConstraint(_in("industry", INDUSTRIES), name="ck_startups_industry"),
        sa.CheckConstraint(_in("business_model", BUSINESS_MODELS), name="ck_startups_business_model"),
        sa.CheckConstraint(_in("stage", STAGES), name="ck_startups_stage"),
        sa.CheckConstraint(_in("launch_timeline", LAUNCH_TIMELINES), name="ck_startups_launch_timeline"),
        sa.CheckConstraint(_in("visibility", VISIBILITIES), name="ck_startups_visibility"),
    )
    op.create_index("ix_startups_owner_id", "startups", ["owner_id"])
    op.create_index("ix_startups_visibility_industry", "startups", ["visibility", "industry"])

    op.create_table(
        "startup_drafts",
        sa.Column("id", UUID, nullable=False),
        sa.Column("owner_id", UUID, nullable=False),
        sa.Column("step", sa.SmallInteger(), nullable=False),
        sa.Column("data", JSONB, nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("owner_id"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint("step BETWEEN 1 AND 4", name="ck_startup_drafts_step"),
    )

    op.create_table(
        "validation_reports",
        sa.Column("id", UUID, nullable=False),
        sa.Column("startup_id", UUID, nullable=False),
        sa.Column("content", JSONB, nullable=False),
        sa.Column("input_version", sa.Integer(), nullable=False),
        sa.Column("is_mock", sa.Boolean(), nullable=False),
        sa.Column("model", sa.String(60), nullable=False),
        sa.Column("generated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("overall_score", sa.SmallInteger(), nullable=False),
        sa.Column("recommendation", sa.String(120), nullable=False),
        sa.Column("evidence_level", sa.String(10), nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["startup_id"], ["startups.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("startup_id", name="uq_validation_reports_startup"),
        sa.CheckConstraint("overall_score BETWEEN 0 AND 100", name="ck_validation_reports_score"),
        sa.CheckConstraint("evidence_level IN ('low','medium')", name="ck_validation_reports_evidence"),
    )

    op.create_table(
        "notifications",
        sa.Column("id", UUID, nullable=False),
        sa.Column("user_id", UUID, nullable=False),
        sa.Column("type", sa.String(30), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("body", sa.String(300), nullable=False),
        sa.Column("link", sa.String(200), nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("dedupe_key", sa.String(80), nullable=True),
        sa.Column("dedupe_once", sa.Boolean(), server_default="false", nullable=False),
        *_ts(),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.CheckConstraint(_in("type", NOTIFICATION_TYPES), name="ck_notifications_type"),
        sa.CheckConstraint("link IS NULL OR (link LIKE '/%' AND link NOT LIKE '//%')", name="ck_notifications_link"),
    )
    op.create_index(
        "ix_notifications_user_read_created", "notifications", ["user_id", "read_at", sa.text("created_at DESC")]
    )
    op.create_index(
        "uq_notif_dedupe",
        "notifications",
        ["user_id", "dedupe_key"],
        unique=True,
        postgresql_where=sa.text("dedupe_key IS NOT NULL AND (read_at IS NULL OR dedupe_once)"),
    )


def downgrade() -> None:
    op.drop_index("uq_notif_dedupe", table_name="notifications")
    op.drop_index("ix_notifications_user_read_created", table_name="notifications")
    op.drop_table("notifications")
    op.drop_table("validation_reports")
    op.drop_table("startup_drafts")
    op.drop_index("ix_startups_visibility_industry", table_name="startups")
    op.drop_index("ix_startups_owner_id", table_name="startups")
    op.drop_table("startups")
    op.drop_table("entrepreneur_profiles")
    op.drop_index("ix_password_reset_tokens_user_id", table_name="password_reset_tokens")
    op.drop_table("password_reset_tokens")
    op.drop_index("ix_refresh_tokens_family_id", table_name="refresh_tokens")
    op.drop_index("ix_refresh_tokens_user_id", table_name="refresh_tokens")
    op.drop_table("refresh_tokens")
    op.drop_index("ix_users_role", table_name="users")
    op.drop_table("users")
