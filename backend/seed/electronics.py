"""Demo configuration 2: electronics assembly (objective O7: the product is not tied to one industry)."""

SITE = ("DZ-ALG", "Usine d’Alger · DZ-ALG", "مصنع الجزائر · DZ-ALG", "Algiers Plant · DZ-ALG")

LINES = [
    ("SMT1", "Ligne CMS 1", "خط التركيب السطحي 1", "SMT line 1", ["SMT-PP1", "SMT-REF1", "SMT-AOI1"]),
    ("THT1", "Ligne traversants", "خط المكونات المثقوبة", "Through-hole line", ["THT-WAVE", "THT-HAND"]),
    ("TEST", "Test final", "الاختبار النهائي", "Final test", ["FT-ICT", "FT-FCT"]),
]

SHIFTS = [
    ("M", "Équipe matin · 07–15", "الوردية الصباحية · 07–15", "Morning shift · 07–15", "07:00", "15:00"),
    ("S", "Équipe soir · 15–23", "الوردية المسائية · 15–23", "Evening shift · 15–23", "15:00", "23:00"),
]

FAMILY = ("ELEC", "Cartes et modules électroniques", "بطاقات ووحدات إلكترونية", "Electronic boards and modules")

PRODUCTS = [
    ("CTRL-PCB-A", "Carte contrôleur A", "بطاقة التحكم A", "Controller board A"),
    ("PSU-24V", "Module d’alimentation 24 V", "وحدة تغذية 24 فولت", "24 V power supply module"),
]

SUPPLIERS = [("SUP-PCB", "Circuits Imprimés du Centre", "", "Central PCB Works")]

CATEGORIES = [
    ("solder", "Brasure", "اللحام", "Solder", False),
    ("comp", "Composant", "المكوّن", "Component", False),
    ("pcb", "Circuit imprimé", "الدارة المطبوعة", "Bare board", False),
    ("elec", "Électrique", "كهربائي", "Electrical", False),
    ("cosm", "Aspect", "المظهر", "Cosmetic", False),
    ("e-oth", "Autre", "أخرى", "Other", True),
]

DEFECT_CODES = [
    ("E-SLD-01", "Pont de brasure", "جسر لحام", "Solder bridge", "solder", "MAJOR"),
    ("E-SLD-02", "Brasure insuffisante", "لحام غير كافٍ", "Insufficient solder", "solder", "MAJOR"),
    ("E-CMP-01", "Composant manquant", "مكوّن مفقود", "Missing component", "comp", "MAJOR"),
    ("E-CMP-02", "Composant inversé (polarité)", "مكوّن معكوس القطبية", "Reversed polarity", "comp", "CRITICAL"),
    ("E-PCB-01", "Piste endommagée", "مسار تالف", "Damaged track", "pcb", "MAJOR"),
    (
        "E-ELC-01",
        "Tension de sortie hors tolérance",
        "جهد الخرج خارج التفاوت",
        "Output voltage out of tolerance",
        "elec",
        "MAJOR",
    ),
    ("E-ELC-02", "Isolement insuffisant", "عزل غير كافٍ", "Insulation resistance too low", "elec", "CRITICAL"),
    ("E-COS-01", "Rayure sur le boîtier", "خدش على الغلاف", "Scratch on enclosure", "cosm", "MINOR"),
]

PART_ZONES = [
    ("E-Z1", "Zone connecteurs", "منطقة الموصلات", "Connector area"),
    ("E-Z2", "Zone puissance", "منطقة القدرة", "Power stage"),
    ("E-Z3", "Microcontrôleur", "المتحكم الدقيق", "Microcontroller"),
    ("E-Z4", "Boîtier", "الغلاف", "Enclosure"),
]

USERS = [
    ("QM-2001", "Rym Saadi", "QUALITY_MANAGER"),
    ("QI-2014", "Walid Ferhat", "QUALITY_INSPECTOR"),
    ("PS-2030", "Imane Cherif", "PRODUCTION_SUPERVISOR"),
    ("AU-2090", "Hakim Ziani", "AUDITOR"),
]

_PCB = [
    (
        "E-C1",
        "E-C1",
        "ATTRIBUTE",
        "Joints de brasure (IPC-A-610 classe 2)",
        "وصلات اللحام (IPC-A-610 الفئة 2)",
        "Solder joints (IPC-A-610 class 2)",
        None,
        None,
        None,
        None,
        0,
        "Aucun pont, manque ou bille de brasure visible à la loupe ×5.",
        True,
        "E-SLD-01",
    ),
    (
        "E-C2",
        "E-C2",
        "ATTRIBUTE",
        "Polarité des composants",
        "قطبية المكوّنات",
        "Component polarity",
        None,
        None,
        None,
        None,
        0,
        "Repère de polarité aligné avec la sérigraphie pour chaque composant polarisé.",
        True,
        "E-CMP-02",
    ),
    (
        "E-C3",
        "E-C3",
        "VARIABLE",
        "Courant au repos",
        "تيار السكون",
        "Quiescent current",
        "MA",
        "8",
        "15",
        "11",
        1,
        "",
        False,
        "E-ELC-01",
    ),
]
_PSU = [
    (
        "E-C1",
        "E-C1",
        "VARIABLE",
        "Tension de sortie",
        "جهد الخرج",
        "Output voltage",
        "V",
        "23.5",
        "24.5",
        "24.0",
        2,
        "",
        False,
        "E-ELC-01",
    ),
    (
        "E-C2",
        "E-C2",
        "VARIABLE",
        "Résistance d’isolement",
        "مقاومة العزل",
        "Insulation resistance",
        "MOHM",
        "100",
        None,
        None,
        0,
        "",
        False,
        "E-ELC-02",
    ),
    (
        "E-C3",
        "E-C3",
        "ATTRIBUTE",
        "Aspect du boîtier",
        "مظهر الغلاف",
        "Enclosure appearance",
        None,
        None,
        None,
        None,
        0,
        "Aucune rayure de plus de 5 mm, aucune fissure.",
        True,
        "E-COS-01",
    ),
]

PLANS = [
    ("IP-PCBA-FINAL", "CTRL-PCB-A", "FINAL", "Contrôle final carte contrôleur A", "0.65", "II", _PCB),
    ("IP-PSU-FINAL", "PSU-24V", "FINAL", "Contrôle final module 24 V", "1.0", "II", _PSU),
]

WORK_ORDERS = [
    ("WO-E-2026-0101", "CTRL-PCB-A", "SMT1", 1200),
    ("WO-E-2026-0102", "PSU-24V", "TEST", 600),
]

LOTS = [
    ("LOT-E-0101-01", "WO-E-2026-0101", 400, "AWAITING"),
    ("LOT-E-0101-02", "WO-E-2026-0101", 400, "IN_PRODUCTION"),
    ("LOT-E-0102-01", "WO-E-2026-0102", 300, "AWAITING"),
]
