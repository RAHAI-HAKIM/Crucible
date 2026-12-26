"""Backfill PlanReview for versions approved before the table existed (decision 49).

One APPROVED review per version that has approved_by/approved_at (APPROVED or RETIRED). self_review is
author == approver; the comment is the stored override_reason (always present for a self-approval, which
required it). Reverse: removes the APPROVED reviews whose reviewed_at equals the version's approved_at, i.e. the rows
this migration wrote (a live approval writes the same instant, so on a database used after the migration
the reverse also removes those; reversing 0002 then drops the table anyway).
"""

from django.db import migrations


def forwards(apps, schema_editor):
    PlanVersion = apps.get_model("plans", "PlanVersion")
    PlanReview = apps.get_model("plans", "PlanReview")
    rows = []
    for v in PlanVersion.objects.filter(approved_by__isnull=False, approved_at__isnull=False):
        if PlanReview.objects.filter(plan_version=v, outcome="APPROVED").exists():
            continue
        self_review = v.author_id == v.approved_by_id
        comment = v.override_reason or ""
        if self_review and not comment:
            comment = "(self-approval recorded before review history existed; no reason stored)"
        rows.append(
            PlanReview(
                plan_version=v,
                reviewer_id=v.approved_by_id,
                outcome="APPROVED",
                comment=comment,
                self_review=self_review,
                reviewed_at=v.approved_at,
            )
        )
    PlanReview.objects.bulk_create(rows)


def backwards(apps, schema_editor):
    PlanVersion = apps.get_model("plans", "PlanVersion")
    PlanReview = apps.get_model("plans", "PlanReview")
    for v in PlanVersion.objects.filter(approved_by__isnull=False, approved_at__isnull=False):
        PlanReview.objects.filter(plan_version=v, outcome="APPROVED", reviewed_at=v.approved_at).delete()


class Migration(migrations.Migration):
    dependencies = [("plans", "0002_plan_review_history")]
    operations = [migrations.RunPython(forwards, backwards)]
