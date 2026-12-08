"""Store package details captured while receiving a new batch."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0004_batch_package_details"
down_revision = "0003_detected_batch_expiry"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("batch_stocks")}
    if "manufactured_on" not in columns:
        op.add_column("batch_stocks", sa.Column("manufactured_on", sa.Date(), nullable=True))
    if "package_size" not in columns:
        op.add_column("batch_stocks", sa.Column("package_size", sa.String(length=128), nullable=True))
    if "package_barcode" not in columns:
        op.add_column("batch_stocks", sa.Column("package_barcode", sa.String(length=512), nullable=True))


def downgrade() -> None:
    columns = {column["name"] for column in inspect(op.get_bind()).get_columns("batch_stocks")}
    for column in ("package_barcode", "package_size", "manufactured_on"):
        if column in columns:
            op.drop_column("batch_stocks", column)
