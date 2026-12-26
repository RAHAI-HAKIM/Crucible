"""Dashboard strings written by the backend, in the reader's language (fr is the fallback)."""

from apps.core.i18n import current_language

TEXT = {
    "fr": {
        "basis_defect_rate": "unités non conformes ÷ unités inspectées, inspections signées de la période",
        "basis_fpy": "unités échantillonnées sans aucun résultat non conforme enregistré, même corrigé ensuite "
        "÷ unités inspectées, inspections signées de la période. Indicateur d'inspection fondé sur les résultats "
        "enregistrés : la retouche physique n'est pas enregistrée, et une même pièce peut compter à plusieurs "
        "étapes",
        "basis_f6": "Disponible avec la gestion des NC (F6)",
        "basis_f7": "Disponible avec les CAPA (F7)",
        "basis_today": "inspections commencées aujourd'hui (heure d'Alger)",
        "basis_held": "lots actuellement bloqués",
        "act_hold": "{lot} bloqué · {reason}",
        "act_release": "{lot} libéré par {who} · {reason}",
        "act_accepted": "{ref} acceptée et signée par {who}",
        "act_defect": "{ref} signalé · {title}",
        "act_evidence": "Preuve ajoutée à {ref} par {who}",
        "act_plan": "Plan {ref} approuvé par {who}",
        "units": "{lot} · {nc} non conformes / {n} unités",
        "units_fpy": "{lot} · {fp} du premier coup / {n} unités",
        "system": "Système",
    },
    "en": {
        "basis_defect_rate": "nonconforming units ÷ units inspected, signed inspections in the period",
        "basis_fpy": "sampled units with no FAIL ever recorded, even if later corrected ÷ units inspected, "
        "signed inspections in the period. An inspection indicator based on recorded results: physical rework "
        "is not recorded, and the same part may count at several stages",
        "basis_f6": "Available with NCR management (F6)",
        "basis_f7": "Available with CAPA (F7)",
        "basis_today": "inspections started today (Algiers time)",
        "basis_held": "lots on hold now",
        "act_hold": "{lot} placed on hold · {reason}",
        "act_release": "{lot} released by {who} · {reason}",
        "act_accepted": "{ref} accepted and signed by {who}",
        "act_defect": "{ref} reported · {title}",
        "act_evidence": "Evidence added to {ref} by {who}",
        "act_plan": "Plan {ref} approved by {who}",
        "units": "{lot} · {nc} nonconforming / {n} units",
        "units_fpy": "{lot} · {fp} first pass / {n} units",
        "system": "System",
    },
    "ar": {
        "basis_defect_rate": "الوحدات غير المطابقة ÷ الوحدات المفحوصة، الفحوص الموقعة في الفترة",
        "basis_fpy": "وحدات العينة التي لم تُسجَّل لها أي نتيجة غير مطابقة، حتى لو صُحّحت لاحقاً ÷ الوحدات "
        "المفحوصة، الفحوص الموقعة في الفترة. مؤشر فحص مبني على النتائج المسجلة: إعادة العمل الفعلية غير مسجلة، "
        "وقد تُحسب القطعة نفسها في عدة مراحل",
        "basis_f6": "متاح مع إدارة عدم المطابقة (F6)",
        "basis_f7": "متاح مع الإجراءات التصحيحية (F7)",
        "basis_today": "الفحوص التي بدأت اليوم (توقيت الجزائر)",
        "basis_held": "الدفعات الموقوفة حالياً",
        "act_hold": "أوقفت {lot} · {reason}",
        "act_release": "أفرج {who} عن {lot} · {reason}",
        "act_accepted": "قُبل {ref} ووقّعه {who}",
        "act_defect": "أُبلغ عن {ref} · {title}",
        "act_evidence": "أضاف {who} دليلاً إلى {ref}",
        "act_plan": "اعتمد {who} الخطة {ref}",
        "units": "{lot} · {nc} غير مطابقة / {n} وحدات",
        "units_fpy": "{lot} · {fp} من المرة الأولى / {n} وحدات",
        "system": "النظام",
    },
}


def texts() -> dict:
    return TEXT.get(current_language(), TEXT["fr"])
