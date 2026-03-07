from django.contrib import admin
from .models import Organization, Repository, Issue, UserJourney, ProgramCalendar


@admin.register(ProgramCalendar)
class ProgramCalendarAdmin(admin.ModelAdmin):
    list_display  = ("code", "name", "year", "apps_open", "apps_close", "active", "last_synced_at")
    list_editable = ("apps_open", "apps_close", "active")
    ordering      = ("apps_close",)
    search_fields = ("code", "name")
    readonly_fields = ("last_synced_at",)
    fieldsets = (
        (None, {"fields": ("code", "name", "year", "active")}),
        ("Dates", {"fields": ("apps_open", "apps_close")}),
        ("Meta", {"fields": ("source_url", "notes", "last_synced_at")}),
    )


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display  = ("name", "github_org", "goldilocks_score", "last_synced_at")
    search_fields = ("name", "github_org")
    list_filter   = ("bus_factor_flag",)


@admin.register(Issue)
class IssueAdmin(admin.ModelAdmin):
    list_display  = ("title", "nlp_difficulty", "difficulty_score", "state")
    list_filter   = ("nlp_difficulty", "state", "has_gfi_label")
    search_fields = ("title",)
