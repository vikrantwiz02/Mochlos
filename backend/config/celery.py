import os
from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("mochlos")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

@app.on_after_configure.connect
def setup_periodic_tasks(sender, **kwargs):
    from celery.schedules import crontab
    # Refresh repo metrics every 6 hours
    sender.add_periodic_task(
        crontab(minute=0, hour="*/6"),
        "apps.repo_intel.tasks.refresh_all_org_metrics",
        name="refresh-repo-metrics",
    )
    # Daily sentiment digest at 08:00 UTC
    sender.add_periodic_task(
        crontab(minute=0, hour=8),
        "apps.sentiment.tasks.generate_daily_digest",
        name="daily-sentiment-digest",
    )
