from django.db import migrations


class Migration(migrations.Migration):
    """
    PostgreSQL didn't honour the AlterField in 0004 (column still NOT NULL).
    Use raw SQL to force the change.
    """

    dependencies = [
        ("repo_intel", "0004_programcalendar_nullable_dates"),
    ]

    operations = [
        migrations.RunSQL(
            sql=[
                "ALTER TABLE repo_intel_programcalendar ALTER COLUMN apps_open  DROP NOT NULL;",
                "ALTER TABLE repo_intel_programcalendar ALTER COLUMN apps_close DROP NOT NULL;",
                "ALTER TABLE repo_intel_programcalendar ALTER COLUMN year SET DEFAULT 0;",
            ],
            reverse_sql=[
                "ALTER TABLE repo_intel_programcalendar ALTER COLUMN apps_open  SET NOT NULL;",
                "ALTER TABLE repo_intel_programcalendar ALTER COLUMN apps_close SET NOT NULL;",
            ],
        ),
    ]
