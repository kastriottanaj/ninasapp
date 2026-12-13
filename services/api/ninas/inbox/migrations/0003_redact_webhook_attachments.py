from django.db import migrations

from ninas.inbox.redaction import redact_payload


def redact_existing_deliveries(apps, schema_editor):
    delivery_model = apps.get_model("inbox", "WebhookDelivery")
    deliveries = delivery_model.objects.using(schema_editor.connection.alias)
    for delivery in deliveries.only("id", "channel", "payload").iterator(chunk_size=100):
        if redact_payload(delivery.channel, delivery.payload):
            deliveries.filter(pk=delivery.pk).update(payload=delivery.payload)


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("inbox", "0002_thread_label_message_edits")]
    operations = [migrations.RunPython(redact_existing_deliveries, migrations.RunPython.noop)]
