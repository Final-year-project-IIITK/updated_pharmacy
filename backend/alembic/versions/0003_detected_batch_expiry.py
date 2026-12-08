"""Store OCR-detected expiry candidates separately from verified expiry."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0003_detected_batch_expiry"
down_revision = "0002_link_sales_to_customers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("batch_stocks")}
    if "detected_expiry_date" not in columns:
        op.add_column("batch_stocks", sa.Column("detected_expiry_date", sa.Date(), nullable=True))
    if "detected_expiry_text" not in columns:
        op.add_column("batch_stocks", sa.Column("detected_expiry_text", sa.String(length=128), nullable=True))


def downgrade() -> None:
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("batch_stocks")}
    if "detected_expiry_text" in columns:
        op.drop_column("batch_stocks", "detected_expiry_text")
    if "detected_expiry_date" in columns:
        op.drop_column("batch_stocks", "detected_expiry_date")
