# F11, F12 and F18 · Terminology and translation status

Status on 27 December 2026; F18 updated on 28 December, F11 and F12 on 30 December. The requirements are in the [specification](../specification/Crucible_Specification_v1.2.md) (F11, F12, F18, NF3). The words shared by the whole application are in [F14 languages](F14_languages_and_rtl.md). This page only adds words for reports, lot traceability and backup.

**Translations are ready. The features are not.** A prepared text does not mean that a function exists.

## What exists today

| Feature | Part | State | Evidence |
|---|---|---|---|
| F11 | CSV export of defects, audited, for four roles | Works in the application | `DefectExportView` in `backend/apps/defects/views.py`; defect inbox and reports page |
| F11 | "Export defects" on the dashboard | A link to the defect inbox, not an export | `DashboardPage.tsx` |
| F11 | Reports page | Offers the CSV export of defects, with filters, and lists the PDF reports as "later". [What is missing](F11_reports_requirements.md) | `ReportsPage.tsx` |
| F11 | Report buttons on the lot and inspection pages | Visible but disabled | `LotHoldPage.tsx`, `InspectionDetailPage.tsx`, `InspectionCompletePage.tsx` |
| F11 | PDF and Excel files, NCR and 8D reports, period report, export of other lists | Not built. A one-page WeasyPrint sample is on the branch `chore/S1-DO-pdf-spike`, not in `main` | No dependency, endpoint or service |
| F12 | Open a lot by its exact code, list of lots on hold | Works | `LotLookupPage.tsx`, `GET /lots/<code>`, `GET /lots/held` |
| F12 | Lot page: status, hold, release, history, plans, inspections, defects | Works | `backend/apps/lots/presenters.py` |
| F12 | NCRs of the lot, with their status | Works, through the NCR API. The lot answer itself still has no NCR and no containment | `LotNcrs.tsx`; [requested changes](F6_F12_integration_notes.md) |
| F12 | CAPA on the lot page | Not available: there is no F7 backend | [F7 requirements](F7_api_requirements.md) |
| F12 | List the lots of a work order, by its complete code | Works | `LotLookupPage.tsx`, `GET /lots?workOrder=` |
| F12 | Search by serial number or supplier lot | Not built. The supplier lot is stored on the lot and a serial number can be stored on an inspected unit, but no endpoint searches them | [Proposed search](F6_F12_integration_notes.md#proposed-lot-search-f12) |
| F18 | Settings (lockout, photos, dashboard threshold…) | Technical administration only, for administrators | `Setting` in `backend/apps/core` |
| F18 | Users | Technical administration only | `backend/apps/accounts/admin.py` |
| F18 | Backup, schedule, encryption, separate storage, restore, restore test | Not built. `infra/README.md` lists the planned scripts; the files do not exist. A [settings screen](F18_backup_requirements.md) is written but not reachable | No script, job, table or endpoint |
| F18 | Data retention (default 5 years) | Not built: there is no such setting | `settings_registry.py` |

## Agreed words

### F11 Reports

| Concept | French | Arabic | English |
|---|---|---|---|
| Report (a document made by Crucible) | Rapport | تقرير | Report |
| Defect report (made by a person) | Déclaration | بلاغ | Defect report |
| Lot inspection report | Rapport de contrôle du lot | تقرير فحص الدفعة | Lot inspection report |
| NCR report, 8D report | Rapport de non-conformité (RNC), rapport 8D | تقرير عدم المطابقة، تقرير 8D | Nonconformance report (NCR), 8D report |
| Period report | Non-conformités et actions correctives sur une période | حالات عدم المطابقة والإجراءات التصحيحية خلال فترة | Nonconformities and corrective actions over a period |
| Generate, export, download | Générer, exporter, télécharger | إنشاء، تصدير، تنزيل | Generate, export, download |
| Reporting period | Période du rapport | فترة التقرير | Reporting period |
| Generated on | Généré le | تاريخ الإنشاء | Generated on |
| Closure status | Statut de clôture | حالة الإغلاق | Closure status |
| File format | Format | الصيغة | Format |

`PDF`, `Excel` and `CSV` stay in Latin letters in the three languages. **Generate** makes a report, **export** takes the data of a list, **download** saves a file that is ready.

### F12 Lot traceability

| Concept | French | Arabic | English |
|---|---|---|---|
| Lot traceability | Traçabilité des lots | تتبع الدفعات | Lot traceability |
| Traceability chain | Chaîne de traçabilité | سلسلة التتبع | Traceability chain |
| Current status | Statut actuel | الحالة الحالية | Current status |
| Lot history (past events) | Historique du lot | السجل الزمني للدفعة | Lot history |
| Audit history of one record | Historique d'audit | سجل التدقيق | Audit history |
| Audit log of the application | Journal d'audit | سجل التدقيق | Audit log |
| Linked records | Fiches liées | السجلات المرتبطة | Linked records |
| Hold, release, reject | Blocage, libération, rejet | إيقاف، إفراج، رفض | Hold, release, rejection |
| Reinspection | Recontrôle | إعادة الفحص | Reinspection |
| Stage | Étape | المرحلة | Stage |
| Serial number, supplier lot | Numéro de série, lot fournisseur | الرقم التسلسلي، دفعة المورّد | Serial number, supplier lot |
| CAPA record | CAPA | ملف CAPA | CAPA |

A **status** is an adjective (« Bloqué », موقوفة). An **event** in the history says what happened (« Lot bloqué », أوقفت الدفعة). A signed inspection never releases a lot by itself, so "accepted" and "released" are not interchangeable.

### F18 Backup and restore

| Concept | French | Arabic | English |
|---|---|---|---|
| Backup, backup file | Sauvegarde, fichier de sauvegarde | نسخة احتياطية، ملف النسخة الاحتياطية | Backup, backup file |
| Restore | Restauration | استعادة | Restore |
| Configured | Configurée | مُعدّة | Configured |
| Scheduled | Planifiée | مجدولة | Scheduled |
| Started, in progress | En cours | قيد التنفيذ | In progress |
| Completed | Terminée | مكتملة | Completed |
| Failed, incomplete | Échouée, incomplète | فاشلة، غير كاملة | Failed, incomplete |
| Restore test, verified | Test de restauration, vérifiée | اختبار الاستعادة، مُتحقَّق منها | Restore test, verified |
| Schedule, frequency | Planification, fréquence | الجدولة، الوتيرة | Schedule, frequency |
| Storage location | Emplacement de stockage | مكان التخزين | Storage location |
| Last completed backup | Dernière sauvegarde terminée | آخر نسخة احتياطية مكتملة | Last completed backup |
| Data retention period | Durée de conservation des données | مدة الاحتفاظ بالبيانات | Data retention period |

- Always write نسخة **احتياطية**. The word النسخة alone means a version of an inspection plan.
- "Completed" is used instead of "successful": the copy was written, nothing more. "Verified" is kept for a backup that was really restored in a test.
- **Data retention** is how long Crucible keeps quality records (specification F18). It is not how long backup files are kept, which the specification does not define.

## Texts corrected on existing screens

| Key | Why |
|---|---|
| `lots.lookupFuture` | Now says exactly what the lot search does and what the lot page leaves out |
| `common.integrationQuestion` | Users read "Integration question" above a plain limit of the release |
| `ui.f4.ho.hist` | The list shows every event of the lot, not only holds and releases |
| `ui.f4.ho.dossier`, `lots.export` | The specification has a lot inspection report, not a "lot dossier" |
| `ui.f4.dt.expTbc` | The format is not "to be confirmed": the specification says PDF. The report is simply not available yet |
| `ui.p.d_export` | "Export" on the dashboard only concerns defects |
| `defects.inbox.exported` | Says that a CSV file is ready |
| `ui.f4.dt.audit`, `ui.p.h_release_p` | One term for the audit history of a record |
| `ui.f4.dn.links`, `ui.f4.dt.signed` | French used « dossier » for a record; the agreed word is « fiche » |
| `lots.releaseReasonHelp`, `inspections.review.overrideHelp` | Arabic said "lot record" where the lot history is meant |
| `lots.kind.CAPA`, `ui.nv.d.rep`, `admin.import.*` (three texts) | Arabic (and one English text) used a second word for CAPA record, analysis and file format |
| `auditLog.eyebrow` | "Traceability" is kept for lots. This page is not reachable yet |

No key was removed or renamed.

## Texts prepared for later screens

55 keys per language, in three groups marked by a comment in the locale files. The reports page uses two texts of `reports` and its own texts; **no screen uses `traceability`.** The F18 settings screen uses `backup`, which now also holds that screen's own texts, and is not reachable yet. The prepared texts only cover what the specification or the [data model](../architecture/data-model.md) already states.

| Group | For | Basis |
|---|---|---|
| `reports` | F11: report types, period, language, format, generate, download, export a list | Specification F11, F13 |
| `traceability` | F12: the four search criteria, current status, CAPA and release sections, empty states | Specification F12 |
| `backup` | F18: content, nightly schedule, location, run states, data retention | Specification F18; `BackupRun` in the data model |

Reuse the existing keys for the rest: `lots.kind`, `lots.history`, `defects.detail.relatedInspections`, `capa.cols.ncrs`, `admin.fields.family`, `auditLog.*`.

Not prepared, because nothing defines them: report status codes, encryption or verification messages, backup file retention, and the monthly summary (after the project). The four `backup.status` names are words for the screen, **not** agreed server codes.

## Texts written by the server

Left unchanged. They belong to the backend owners of each area.

| File in `backend/apps` | Problem | Suggested wording |
|---|---|---|
| `lots/presenters.py`, lines 65 to 68 (lots) | Lot statuses are masculine in Arabic, but دفعة is feminine | مقبولة، موقوفة، مُفرج عنها، مغلقة |
| `lots/presenters.py`, line 164 (lots) | The arrow `→` points the wrong way in Arabic | Send both status codes and let the interface draw the arrow, or use `←` in Arabic |
| `lots/presenters.py`, lines 29 and 30 (lots) | « {nc} وحدات غير مطابقة » is wrong for most numbers | الوحدات غير المطابقة: {nc} ≥ Re {re} |
| `defects/views.py`, lines 121 to 135 (defects) | The CSV has English column names and raw codes in every language. F11 asks for reports in Arabic or French | Decide with the F11 owner: translated headers, or stable codes for data exchange |
| `analytics/texts.py`, lines 7 to 14 (dashboard) | French says « inspections signées », « retouche » and « NC » | contrôles signés, reprise, RNC |
| `analytics/texts.py`, lines 46 to 52 (dashboard) | Arabic says الفحوص; the interface says الفحوصات | الفحوصات |
| `analytics/texts.py`, lines 60 and 61 (dashboard) | « {n} وحدات » is wrong for most numbers | الوحدات: {n} |

## For a native Arabic reader

| Text | Question |
|---|---|
| إعادة الفحص (reinspection) | Clear next to إعادة العمل (rework)? |
| مدة الاحتفاظ بالبيانات (data retention) | Or مدة حفظ البيانات? |
| سجل التدقيق | Used for the audit history of one record and for the whole log. Is one term enough? |

**No native speaker has approved these texts.**

## Before F11, F12 and F18 are fully integrated

1. **F11:** the PDF engine with an Arabic font, the report endpoints, and the choice about CSV headers: [requirements](F11_reports_requirements.md). The 8D and period reports also need F7.
2. **F12:** a search by serial number and supplier lot in the API ([proposal](F6_F12_integration_notes.md#proposed-lot-search-f12)), and the CAPA links once F7 exists. The chain on the lot page shows ten defects at most; the list below it shows them all.
3. **F12, layout:** done. Since 28 December the lot code field and the search fields of the lists are visible on phones; only the search of the top bar is hidden there.
4. **F18:** the backup and restore scripts, their schedule, the agreed run states and a restore test, then the [API that the settings screen waits for](F18_backup_requirements.md).
5. When a screen starts to use a prepared text, check it again on that screen in the three languages and delete the ones that are not needed.
