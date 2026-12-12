from django.db import migrations


class Migration(migrations.Migration):
    """Display numbers come from a Postgres sequence so concurrent orders never collide.

    A display number is shown on tickets and receipts but never grants access to an order.
    """

    dependencies = [("orders", "0001_initial")]

    operations = [
        migrations.RunSQL(
            "CREATE SEQUENCE IF NOT EXISTS orders_order_number_seq START 1001",
            "DROP SEQUENCE IF EXISTS orders_order_number_seq",
        )
    ]
