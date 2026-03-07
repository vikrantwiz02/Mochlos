from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("repo_intel", "0002_user_journey"),
    ]

    operations = [
        migrations.CreateModel(
            name="ProgramCalendar",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("code", models.CharField(max_length=30, unique=True)),
                ("name", models.CharField(max_length=120)),
                ("year", models.IntegerField(default=0)),
                ("apps_open",  models.DateField(null=True, blank=True)),
                ("apps_close", models.DateField(null=True, blank=True)),
                ("active", models.BooleanField(default=True)),
                ("source_url", models.URLField(blank=True)),
                ("last_synced_at", models.DateTimeField(blank=True, null=True)),
                ("notes", models.TextField(blank=True)),
            ],
            options={"ordering": ["apps_close"]},
        ),
    ]
