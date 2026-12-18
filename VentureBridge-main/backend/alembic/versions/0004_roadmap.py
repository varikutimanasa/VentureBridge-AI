"""roadmap: startup_milestones

Revision ID: 0004_roadmap
Revises: 0003_network
Create Date: 2026-01-04 00:00:00
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_roadmap"
down_revision = "0003_network"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB(astext_type=sa.Text())
STAGES = (
    "('idea_validation','customer_research','market_research','mvp_development',"
    "'product_testing','marketing_launch','customer_acquisition','investor_preparation')"
)


def upgrade() -> None:
    op.create_table(
        "startup_milestones",
        sa.Column("id", UUID, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("startup_id", UUID, nullable=False),
        sa.Column("stage", sa.String(30), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(12), server_default="todo", nullable=False),
        sa.Column("tasks", JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("is_mock", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_by_id", UUID, nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["startup_id"], ["startups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["updated_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.UniqueConstraint("startup_id", "stage", name="uq_startup_milestones_stage"),
        sa.CheckConstraint(f"stage IN {STAGES}", name="ck_startup_milestones_stage"),
        sa.CheckConstraint("status IN ('todo','in_progress','done')", name="ck_startup_milestones_status"),
        sa.CheckConstraint("position BETWEEN 0 AND 7", name="ck_startup_milestones_position"),
    )
    op.create_index("ix_startup_milestones_startup_position", "startup_milestones", ["startup_id", "position"])


def downgrade() -> None:
    op.drop_table("startup_milestones")
