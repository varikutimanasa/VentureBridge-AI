"""strategy: swot, market, competitors, marketing, business plan, cost estimate reports

Revision ID: 0002_strategy
Revises: 0001_core
Create Date: 2026-01-02 00:00:00
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_strategy"
down_revision = "0001_core"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB(astext_type=sa.Text())

# (table, unique constraint name, extra columns)
TABLES = (
    ("swot_reports", "uq_swot_reports_startup", ()),
    ("market_analysis_reports", "uq_market_analysis_reports_startup", ()),
    ("competitor_analyses", "uq_competitor_analyses_startup", ()),
    ("marketing_strategies", "uq_marketing_strategies_startup",
     (("completed_task_ids", JSONB, sa.text("'[]'::jsonb")),)),
    ("business_plans", "uq_business_plans_startup",
     (("edited_sections", JSONB, sa.text("'{}'::jsonb")),)),
    ("cost_estimates", "uq_cost_estimates_startup", ()),
)


def upgrade() -> None:
    for table, uq, extras in TABLES:
        cols = [
            sa.Column("id", UUID, nullable=False),
            sa.Column("startup_id", UUID, nullable=False),
            sa.Column("content", JSONB, nullable=False),
            sa.Column("input_version", sa.Integer(), nullable=False),
            sa.Column("is_mock", sa.Boolean(), nullable=False),
            sa.Column("model", sa.String(60), nullable=False),
            sa.Column("generated_at", sa.DateTime(timezone=True), nullable=False),
        ]
        for name, type_, default in extras:
            cols.append(sa.Column(name, type_, server_default=default, nullable=False))
        if table == "business_plans":
            cols.append(sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True))
        cols += [
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.ForeignKeyConstraint(["startup_id"], ["startups.id"], ondelete="CASCADE"),
            sa.UniqueConstraint("startup_id", name=uq),
        ]
        op.create_table(table, *cols)


def downgrade() -> None:
    for table, _uq, _extras in reversed(TABLES):
        op.drop_table(table)
