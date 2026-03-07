from django.db import migrations, models


def wipe_hardcoded_rows(apps, schema_editor):
    """Remove any rows inserted by the old seed — sync_program_calendar owns this data now."""
    ProgramCalendar = apps.get_model("repo_intel", "ProgramCalendar")
    ProgramCalendar.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("repo_intel", "0003_programcalendar"),
    ]

    operations = [
        # Wipe hardcoded seed rows — all dates come from sync_program_calendar going forward
        migrations.RunPython(wipe_hardcoded_rows, migrations.RunPython.noop),

        # Make date fields nullable so placeholder rows can exist while awaiting live fetch
        migrations.AlterField(
            model_name="programcalendar",
            name="year",
            field=models.IntegerField(default=0),
        ),
        migrations.AlterField(
            model_name="programcalendar",
            name="apps_open",
            field=models.DateField(null=True, blank=True),
        ),
        migrations.AlterField(
            model_name="programcalendar",
            name="apps_close",
            field=models.DateField(null=True, blank=True),
        ),
    ]
