"""Demo configuration 1: precision machining (the values the frontend mocks already use)."""

SITE = ("DZ-ORN", "Usine d’Oran · DZ-ORN", "مصنع وهران · DZ-ORN", "Oran Plant · DZ-ORN")

LINES = [
    ("L1", "Ligne 1 · Usinage", "الخط 1 · التشغيل", "Line 1 · Machining", ["ST-05", "ST-06", "ST-07", "ST-08"]),
    ("L2", "Ligne 2 · Assemblage", "الخط 2 · التجميع", "Line 2 · Assembly", ["AS-11", "AS-12", "AS-13"]),
    (
        "L3",
        "Ligne 3 · Traitement thermique",
        "الخط 3 · المعالجة الحرارية",
        "Line 3 · Heat treatment",
        ["HT-01", "HT-02"],
    ),
    ("L4", "Ligne 4 · Revêtement", "الخط 4 · الطلاء", "Line 4 · Coating", ["CT-01", "CT-02"]),
]

SHIFTS = [
    ("A", "Équipe A · 06–14", "الوردية A · 06–14", "Shift A · 06–14", "06:00", "14:00"),
    ("B", "Équipe B · 14–22", "الوردية B · 14–22", "Shift B · 14–22", "14:00", "22:00"),
    ("C", "Équipe C · 22–06", "الوردية C · 22–06", "Shift C · 22–06", "22:00", "06:00"),
]

FAMILY = ("MACH", "Pièces usinées", "قطع مشغولة", "Machined parts")

PRODUCTS = [
    ("DS-20", "Arbre de transmission Ø20", "عمود إدارة Ø20", "Drive shaft Ø20"),
    ("BRK-40", "Support de fixation 40", "حامل تثبيت 40", "Mounting bracket 40"),
    ("HSG-12", "Corps de pompe 12", "غلاف مضخة 12", "Pump housing 12"),
]

SUPPLIERS = [("SUP-ACIER", "Aciéries de l’Ouest", "", "Western Steelworks")]

CATEGORIES = [
    ("dim", "Dimensionnel", "أبعاد", "Dimensional", False),
    ("surf", "État de surface", "تشطيب السطح", "Surface finish", False),
    ("burr", "Bavure / arête", "نتوء / حافة", "Burr / edge", False),
    ("thread", "Filetage", "اللولبة", "Thread", False),
    ("por", "Porosité", "المسامية", "Porosity", False),
    ("coat", "Revêtement", "الطلاء", "Coating", False),
    ("align", "Désalignement", "عدم المحاذاة", "Misalignment", False),
    ("cont", "Contamination", "التلوث", "Contamination", False),
    ("oth", "Autre", "أخرى", "Other", True),
]

DEFECT_CODES = [
    ("D-DIM-01", "Diamètre au-dessus de la LSS", "القطر فوق الحد الأعلى", "Diameter above USL", "dim", "MAJOR"),
    ("D-DIM-02", "Longueur hors tolérance", "الطول خارج التفاوت", "Length out of tolerance", "dim", "MAJOR"),
    ("D-SRF-03", "Rayure sur la portée", "خدش على سطح المحمل", "Surface scratch on journal", "surf", "MINOR"),
    (
        "D-BUR-01",
        "Bavure sur rainure de clavette",
        "نتوء على حافة مجرى الخابور",
        "Burr on keyway edge",
        "burr",
        "MAJOR",
    ),
    (
        "D-THR-02",
        "Filetage : le calibre N’entre-pas pénètre",
        'مقياس "لا يدخل" يدخل اللولبة',
        "Thread No-Go gauge enters",
        "thread",
        "MAJOR",
    ),
    ("D-POR-01", "Porosité dans la paroi", "مسامية في جدار الصب", "Porosity in casting wall", "por", "MAJOR"),
    ("D-COT-04", "Épaisseur de revêtement faible", "سماكة الطلاء منخفضة", "Coating thickness low", "coat", "MINOR"),
    (
        "D-CRK-01",
        "Fissure au rayon de raccordement",
        "شرخ عند نصف قطر الوصلة",
        "Crack at fillet radius",
        "dim",
        "CRITICAL",
    ),
    (
        "D-CON-02",
        "Contamination d’huile sur la face",
        "تلوث بالزيت على الوجه",
        "Oil contamination on face",
        "cont",
        "MAJOR",
    ),
    ("D-ALN-01", "Désalignement d’alésage", "عدم محاذاة التجويف", "Bore misalignment", "align", "MAJOR"),
]

PART_ZONES = [
    ("Z1", "Chanfrein · extrémité gauche", "الشطفة · الطرف الأيسر", "Chamfer · left end"),
    ("Z2", "Portée de roulement", "محمل الارتكاز", "Bearing journal"),
    ("Z3", "Épaulement / rayon", "الكتف / نصف القطر", "Shoulder / fillet radius"),
    ("Z4", "Rainure de clavette", "مجرى الخابور", "Keyway"),
    ("Z5", "Corps principal", "الجسم الرئيسي", "Main body"),
    ("Z6", "Filetage · extrémité droite", "اللولبة · الطرف الأيمن", "Thread · right end"),
]

USERS = [
    # work_id, full name, role
    ("QM-0102", "Amel Haddad", "QUALITY_MANAGER"),
    ("QI-0417", "Samir Benali", "QUALITY_INSPECTOR"),
    ("PS-0233", "Karim Touati", "PRODUCTION_SUPERVISOR"),
    ("AD-0007", "Lina Mansouri", "ADMINISTRATOR"),
    ("AO-0311", "Yacine Kaci", "ACTION_OWNER"),
    ("AU-0050", "Nora Belkacem", "AUDITOR"),
]

_DS20 = [
    # stable key, code, kind, fr, ar, en, unit, lsl, usl, nominal, decimals, criterion fr, photo, defect code
    (
        "C-01",
        "C-01",
        "VARIABLE",
        "Diamètre de l’arbre",
        "قطر العمود",
        "Shaft diameter",
        "MM",
        "19.8",
        "20.2",
        "20.0",
        2,
        "",
        False,
        "D-DIM-01",
    ),
    (
        "C-02",
        "C-02",
        "VARIABLE",
        "Longueur totale",
        "الطول الكلي",
        "Overall length",
        "MM",
        "249.5",
        "250.5",
        "250.0",
        2,
        "",
        False,
        "D-DIM-02",
    ),
    (
        "C-03",
        "C-03",
        "ATTRIBUTE",
        "État de surface",
        "تشطيب السطح",
        "Surface finish",
        None,
        None,
        None,
        None,
        0,
        "Aucune rayure, bosse ou trace d’outil visible à 30 cm sous l’éclairage atelier (VS-04).",
        True,
        "D-SRF-03",
    ),
    (
        "C-04",
        "C-04",
        "ATTRIBUTE",
        "Calibre filetage Entre/N’entre pas",
        "مقياس اللولبة يدخل/لا يدخل",
        "Thread gauge Go/No-Go",
        None,
        None,
        None,
        None,
        0,
        "Le calibre Entre passe entièrement ; le N’entre-pas ne dépasse pas deux tours.",
        False,
        "D-THR-02",
    ),
]
_BRK40 = [
    (
        "C-01",
        "C-01",
        "VARIABLE",
        "Entraxe des trous",
        "المسافة بين الثقوب",
        "Hole spacing",
        "MM",
        "79.8",
        "80.2",
        "80.0",
        2,
        "",
        False,
        None,
    ),
    ("C-02", "C-02", "VARIABLE", "Planéité", "الاستواء", "Flatness", "MM", None, "0.1", "0.03", 3, "", False, None),
    (
        "C-03",
        "C-03",
        "ATTRIBUTE",
        "Aspect de soudure",
        "الفحص البصري للحام",
        "Weld visual",
        None,
        None,
        None,
        None,
        0,
        "Cordon continu, sans fissure ni porosité visible.",
        True,
        None,
    ),
]
_HSG12 = [
    (
        "C-01",
        "C-01",
        "VARIABLE",
        "Diamètre d’alésage",
        "قطر التجويف",
        "Bore diameter",
        "MM",
        "41.95",
        "42.05",
        "42.0",
        3,
        "",
        False,
        "D-ALN-01",
    ),
    (
        "C-02",
        "C-02",
        "ATTRIBUTE",
        "Porosité de fonderie",
        "مسامية الصب",
        "Casting porosity",
        None,
        None,
        None,
        None,
        0,
        "Aucun pore visible de plus de 0,5 mm sur les faces d’étanchéité.",
        True,
        "D-POR-01",
    ),
    (
        "C-03",
        "C-03",
        "ATTRIBUTE",
        "Test d’étanchéité",
        "اختبار التسرب",
        "Leak test",
        None,
        None,
        None,
        None,
        0,
        "Aucune chute de pression à 6 bar pendant 30 s.",
        False,
        None,
    ),
]

PLANS = [
    # code, product, stage, fr name, aql, level, characteristics
    ("IP-DS20-FINAL", "DS-20", "FINAL", "Contrôle final arbre DS-20", "1.0", "II", _DS20),
    ("IP-DS20-INPR", "DS-20", "IN_PROCESS", "Contrôle en cours arbre DS-20", "1.5", "II", _DS20[:2]),
    ("IP-HSG12-FINAL", "HSG-12", "FINAL", "Contrôle final corps HSG-12", "1.0", "II", _HSG12),
    ("IP-BRK40-FINAL", "BRK-40", "FINAL", "Contrôle final support BRK-40", "1.0", "II", _BRK40),
    ("IP-BRK40-INC", "BRK-40", "INCOMING", "Réception support BRK-40", "2.5", "II", _BRK40[:1]),
]

WORK_ORDERS = [
    # code, product, line, quantity
    ("WO-2026-3318", "DS-20", "L1", 2000),
    ("WO-2026-3309", "BRK-40", "L2", 1800),
    ("WO-2026-3312", "HSG-12", "L1", 900),
]

LOTS = [
    # code, work order, quantity, status (only states that need no inspection history)
    ("LOT-24-1188", "WO-2026-3318", 500, "AWAITING"),
    ("LOT-24-1189", "WO-2026-3318", 500, "IN_PRODUCTION"),
    ("LOT-24-1184", "WO-2026-3309", 600, "AWAITING"),
    ("LOT-24-1183", "WO-2026-3309", 600, "AWAITING"),
    ("LOT-24-1180", "WO-2026-3312", 300, "AWAITING"),
]
