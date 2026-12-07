ENSIA — Third-year software development project

# **Crucible**

Quality control and defect tracking on the production line

Product Specification and Business Plan

A configurable, industry-agnostic web application for manufacturers, available in Arabic and French

### **Students**

- RAHAI Mohamed Abdelhakim (Team leader) BENCHIBANE Mouminat ALLALI Bouchra

- HAMADACHE Thoraya MERAD Ouijdane RAHMANI Rania

December 2026

Crucible Product Specification and Business Plan

December 2026

## **Document control**

|**Document**|Crucible: Product Specification and Business Plan|
|---|---|
|**Version and status**|1.2, draft for team review. Changes from 1.1: first market, scope, price tiers, finance,<br>risks, roles and dated plan|
|**Date**|6 December 2026|
|**Programme**|ENSIA, third-year software development project|
|**Project title**|Quality control and defect tracking: record inspections on a production line, log defects<br>and follow corrective actions|
|**Product type**|Web application (browser, tablet-friendly), hosted in Algeria or installed on the plant<br>network|
|**Figure status tags**|[V] verified in a cited source read between 3 November and 6 December 2026 (some<br>sources are dated); [E] team estimate with no published source; [A] assumption to be<br>confirmed by a named test. Appendix B lists the sources.|



1

Crucible Product Specification and Business Plan

December 2026

## **Contents**

|**1**<br>**Exe**|**cutive Summary**|**4**|
|---|---|---|
|**2**<br>**Mis**|**sion, Problem and Vision**|**4**|
|2.1|Problem statement . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>4|
|2.2|Why the problem matters . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>5|
|2.3|Mission<br>. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>5|
|2.4|Vision . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>5|
|2.5|Project objectives . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>5|
|**3**<br>**Ma**|**rket Research and Algerian Context**|**6**|
|3.1|The Algerian industrial and quality landscape . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>6|
|3.2|Market size . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>6|
|3.3|Target segments and launch geography . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>7|
|3.4|Standards, regulation and hosting rules<br>. . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>7|
|**4**<br>**Co**|**mpetitive Landscape**|**8**|
|4.1|Comparison . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>8|
|4.2|Positioning<br>. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>9|
|**5**<br>**Use**|**rs, Roles and Use Cases**|**9**|
|5.1|Roles . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>9|
|5.2|Permissions . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>10|
|5.3|Key scenarios . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>10|
|**6**<br>**Pro**|**duct and Functionalities**|**11**|
|6.1|Product overview . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>11|
|6.2|Version 1: committed scope . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>11|
|6.3|Not in version 1 . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>13|
|6.4|Core workflow and rules . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>14|
|6.5|Calculations and quality rules . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>14|
|6.6|Traceability to ISO 9001:2015 . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>15|
|**7**<br>**Tec**|**hnical Approach and Non-Functional Requirements**|**15**|
|7.1|Architecture and technology choices<br>. . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>15|
|7.2|Non-functional requirements . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>16|
|7.3|Security, privacy and legal compliance . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>16|
|7.4|Testing and quality strategy . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>17|
|7.5|Deployment and operations . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>18|
|**8**<br>**Bra**|**nd Identity**|**18**|
|**9**<br>**Bus**|**iness Model and Financial Projections**|**18**|
|9.1|Revenue streams and pricing<br>. . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>19|
|9.2|Three-year revenue forecast . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>19|
|9.3|Assumptions behind the forecast<br>. . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>21|
|9.4|Year-1 operating costs . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . .<br>21|



2

Crucible Product Specification and Business Plan

December 2026

|9.5<br>Years 2 and 3: costs and result . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>22|
|---|---|
|**10 Unit Economics and Funding**|**22**|
|10.1 What one customer is worth . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>22|
|10.2 What one customer costs<br>. . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>23|
|10.3 Funding and runway . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>23|
|**11 Marketing and Growth Strategy**|**24**|
|11.1 Phased go-to-market . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>24|
|11.2 Acquisition tactics and Year-1 budget<br>. . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>24|
|**12 Retention and Success Metrics**|**25**|
|12.1 Retention strategy . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>25|
|12.2 Success metrics . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . . . . . . . . . .<br>25|
|**13 Risks and Mitigations**|**26**|
|**14 Team and Responsibilities**|**28**|
|**15 Milestones**|**29**|
|**A Glossary**|**29**|
|**B Sources**|**30**|



3

Crucible Product Specification and Business Plan

December 2026

## **1 Executive Summary**

Production lines generate quality information continuously. Its value depends on whether it is recorded at the time of inspection, linked to the lot concerned, and followed until the underlying cause has been addressed and the effectiveness of the corrective action verified. In many Algerian plants, quality records are believed to be kept on paper checklists and individual spreadsheets. This is a working hypothesis that the project will test, not a claim about every manufacturer. Where it holds, defects are difficult to trace, recurring problems go unnoticed and evidence for customers or auditors takes days to assemble.

Crucible is a configurable, industry-agnostic web application for recording production-line inspections, documenting defects with their severity and evidence, managing non-conformance reports (NCR) and following corrective and preventive actions (CAPA) through to verified effectiveness. The platform holds no knowledge of any particular industry: products, characteristics, tolerances, defect catalogues, severities, inspection frequencies and workflows are configuration data, so the same installation can serve a machining shop, a plastics plant or an electronics assembly line. Version 1 is built and demonstrated first for precision-machined parts and electronics assembly. It runs in a browser on a plant PC or shop-floor tablet, offers Arabic and French interfaces, and can be hosted in Algeria or installed on the plant network. It supports quality-management practices associated with ISO 9001:2015 and does not certify compliance with the standard.

|**Item**|**Summary**|
|---|---|
|**Problem**|Inspection results, defects and corrective actions are scattered across paper and<br>spreadsheets, slow to retrieve, hard to trace to a lot and rarely analysed.|
|**Target customer**|Algerian manufacturing SMEs (20 to 250 staff) that must document quality for industrial or<br>export customers, starting with precision-machined parts and electronics assembly. The<br>architecture serves any sector.|
|**Value proposition**|One linked chain from inspection to verified corrective action, by lot and work order, with a<br>sampling rule per plan (ISO 2859-1 AQL, fixed size, 100%, first piece), Arabic and French<br>right-to-left interfaces and SME pricing in dinars.|
|**Business model**|Yearly-billed subscription per site (Starter 6,000, Standard 15,000, Business 35,000 DZD per<br>month) plus a one-time onboarding fee of 40,000 DZD, which also pays for a three-month<br>pilot (§ 9.1).|
|**Financial outlook**|Base case: revenue of 0.6, 3.3 and 9.0 million DZD in Years 1 to 3, with a loss in Year 2 and<br>a small profit in Year 3. Stretch case: 0.6, 5.3 and 17.6 million. Year-1 funding need of<br>400,000 DZD, about 1.2 million over two years in the base case (§ 9, § 10).|
|**Differentiation**|ISO 2859-1 sampling inspection at line level, a defect-to-CAPA chain traceable by lot,<br>Arabic and French right-to-left interfaces, and Algerian hosting and pricing in dinars.<br>Low-cost foreign tools already offer NCR, CAPA and basic SPC. Based on public<br>information, not hands-on tests (§ 4).|
|**Main risks**|Access to real plants and data (R3), compliance with Law 18-07 as amended (R1),<br>shop-floor adoption (R4), team capacity in a short calendar (R6) and the cost of hosting<br>each customer (R16). R1 to R3 are go/no-go gates (§13).|



## **2 Mission, Problem and Vision**

### **2.1 Problem statement**

Quality information is captured late, scattered across paper records or spreadsheets, and weakly linked to the inspection, the defect, the affected lot and the action taken. Quality managers therefore struggle to answer four basic questions: who inspects what, how often and against which limits; whether every defect was recorded with its context; what was done about it; and how performance evolves over time. Which defect is most frequent this month? Which supplier lot caused it? Was the corrective action of March effective? Is the process still stable? Without connected records, decisions rest on incomplete information and recurring problems go unnoticed.

4

Crucible Product Specification and Business Plan

December 2026

### **2.2 Why the problem matters**

- **Poor quality is paid for several times.** Defects detected late cost more than those caught at the source. Scrap, rework, returns and replaced goods all reduce margins.

- **Customers and auditors ask for evidence.** ISO 9001:2015 requires organisations to react to nonconformities, retain documented information on the actions taken and their results (clause 10.2), and control nonconforming outputs (clause 8.7). Structured records demonstrate this far more easily than folders of paper.

- **Formal quality systems are still uncommon.** In January 2017 the head of certification at ALGERAC estimated, without citing an official count, that between 500 and 1,000 Algerian firms were ISO-certified, out of a potential 60,000 [V, dated]. A 2026 paper cites 3,188 ISO 9001 certificates for late 2024, counting certificates in all sectors and not firms [V, secondary]. Either way, formal certification is held by a small minority of Algerian firms.

- **Production is not yet stable everywhere.** In the ONS survey for Q2 2024, production was limited to 50–75% of capacity overall and about 62% of public industrial establishments reported frequent equipment breakdowns [V]. Recording defects at the source is more useful where equipment is unstable, which is an inference and not a finding.

- **Export ambitions need documented quality.** Condor states that it holds about half of Algeria’s household-appliance exports and sells in 18 markets [V, company claim, July 2026]. Manufacturers serving international markets may need to evidence inspection results, conformity and corrective actions.

### **2.3 Mission**

_To provide manufacturers with a simple, affordable and trustworthy way to record quality information, trace non-conformities and ensure that required corrective actions are followed through and verified._

### **2.4 Vision**

Within three to five years, Crucible aims to become a trusted quality-management solution for small and medium-sized manufacturers in Algeria, with possible expansion to French-speaking North and West Africa. It would evolve from a configurable recording and tracking platform into a broader quality assistant, integrated with measuring instruments and ERP systems, with computer-vision help for classifying defect photos and early warnings when a process drifts. These are ambitions, not forecasts: none is assumed in the financial plan (§ 9) and each requires its own validation.

### **2.5 Project objectives**

The objectives below define what the project must demonstrate in Week 14. They are separate from the commercial ambitions above.

|**#**|**Objective**|**How it is measured**|
|---|---|---|
|**O1**|Deliver a working web application<br>covering every Must feature of § 6.2.|Live demonstration of UC1 and UC2 (§ 5.3) on a staging server.|
|**O2**|Make the defect-to-CAPA chain<br>traceable by lot.|From any lot code, one view shows its inspections, defects, NCR<br>and CAPA.|
|**O3**|Prove that the inspection screen is usable<br>on the shop floor.|Usability test with at least 5 users: median time to log a defect of<br>60 seconds or less and at least 80% task success.|
|**O4**|Produce trustworthy quality calculations.|AQL sample sizes and SPC limits match the published reference<br>tables and a NumPy/R cross-check in automated tests.|
|**O5**|Validate the need, the price and the<br>configurable model with practitioners.|At least 5 interviews with quality practitioners (plant quality<br>staff or ISO consultants) and a hands-on trial of a reference<br>product by the end of the project, and 15 interviews by the end<br>of Phase 1 (§ 11.1), each with a price reaction. Two letters of<br>intent stating price and start date are pursued in parallel, with a<br>simulated pilot as fallback (R3).|
|**O6**|Document the data-protection approach<br>under Algerian law.|Processing register, privacy notice and a written ANPDP enquiry<br>(R1).|



5

Crucible Product Specification and Business Plan

December 2026

**O7** Demonstrate that the product is Two different industry configurations (a machined-parts line and industry-agnostic. an electronics-assembly line) are set up through the interface, without code changes, and run live in the Week-14 demonstration.

## **3 Market Research and Algerian Context**

### **3.1 The Algerian industrial and quality landscape**

The table collects the facts that bear on demand for a quality-recording tool. Several are dated or come from press coverage of official statements; the status tag shows which.

|**Fact**|**Value**|**Source and status**|
|---|---|---|
|Registered production<br>operators|374,748 in early December 2025, up<br>from 338,039 in 2020: 99,319 legal<br>persons and 275,429 natural persons<br>(73%), in production of goods and<br>services. Size not broken down.|Minister of Internal Trade, reported by TSA<br>Algérie and Horizons (APS). [V]|
|Certification coverage|About 60,000 firms for which<br>certification is relevant; 500 to 1,000<br>ISO-certified, roughly 1% to 2%. An<br>estimate; no official count was cited.|ALGERAC head of certification, January 2017.<br>[V, dated]|
|ISO 9001 certificates|3,188 at the end of 2024, all sectors;<br>certificates, not firms.|IANOR figure cited in a 2026 academic paper. [V,<br>secondary]|
|Certification market|7 or 8 certification bodies, one national<br>(IANOR). Certification costs 500,000 to<br>1,000,000 DZD and consulting up to<br>5,000,000 DZD.|ALGERAC head of certification, January 2017.<br>[V, dated]|
|Accreditation|ALGERAC is the only national<br>accreditation body and has accredited<br>about 100 conformity-assessment bodies<br>since 2009. IANOR publishes standards.<br>Where no Algerian standard exists, the<br>ISO standard prevails.|US Commercial Service, Algeria Country<br>Commercial Guide. [V]|
|Production conditions|Q2 2024: production limited to 50–75%<br>of capacity; about 62% of public firms<br>report frequent equipment breakdowns.|ONS survey reported by Algérie360, November<br>2024. [V]|
|Policy priority|“Development of the quality and<br>conformity system” is one of six<br>priorities in the Ministry of Industry’s<br>2027 budget.|Upgrowth.dz, PLF 2027. [V]|
|How plants record<br>inspections today|Paper and spreadsheets in many plants.|No survey found. [A] Tested in the practitioner<br>interviews.|



### **3.2 Market size**

The market is sized from the number of plants upward, because a global quality-software figure says little about how many Algerian factories will pay a subscription in dinars.

|**Layer**|**Size**|**Basis**|**Status**|
|---|---|---|---|
|Registered production<br>operators|374,748|Commerce register, December 2025. Only 99,319 are<br>legal persons; the rest are natural persons. Not a<br>market base.|[V]|
|Employer SMEs with 10 to|about 34,000 to|2019 data and a 2026 citation of the same series.|[V, dated]|
|249 staff, all sectors|36,000|||
|ISO 9001 certificates|3,188|Late 2024, all sectors; certificates, not firms.|[V,<br>secondary]|



6

Crucible Product Specification and Business Plan

December 2026

|TAM: firms for which<br>formal quality management<br>is relevant|60,000|ALGERAC head of certification’s estimate, 2017; no<br>official count cited.|[V, dated]|
|---|---|---|---|
|SAM: manufacturing plants<br>with 20 to 250 staff in the<br>target regions|up to about 2,700|20% of employer SMEs in manufacturing, 70% of<br>them with 20 or more staff, 55% in the target regions:<br>factors that are the team’s guesses. The earlier figure<br>of 4,000 is kept as a ceiling, since it equals 11% to<br>12% of all employer SMEs. To be replaced by ONS or<br>ministry counts.|[I]|
|SOM: paying customers by<br>the end of Year 3|60 (base), 120<br>(stretch)|2.2% and 4.4% of the 2,700 plants. No benchmark for<br>pilot conversion or customer counts in Algerian<br>industrial software was found, and 40 to 60 customers<br>is the range to test.|Plan|
|SAM in value|about 486 million<br>DZD per year|2,700 plants _×_ 180,000 DZD average yearly<br>subscription.|Calculation|



Year-3 revenue of 9.0 million DZD in the base case is about 1.8% of the SAM value, and 17.6 million in the stretch case 3.6%, which is a more useful check on the forecast than any global figure. The SAM is the key assumption: if the true number were half, the base case would need 4.4% of the plants and the stretch case 8.9%.

### **3.3 Target segments and launch geography**

The product is configurable, but the launch is not neutral. The first two segments are those of the plants that answered the team’s request for a partner, and they are served by what version 1 does best. The rest are go-to-market priorities for later phases, not product limits.

|**Segment**|**Typical inspection needs**|**First regions**|
|---|---|---|
|Precision-machined parts<br>and mechanical<br>subcontractors (first)|Measured characteristics against tolerances, first-piece<br>approval after setup, in-process checks, gauges and<br>measuring-machine reports, customer-imposed inspection<br>and 8D reports, traceability by work order.|Jijel, Algiers belt, Annaba,<br>Oran|
|Electrical, electronics and<br>appliance assembly (first)|End-of-line functional tests and supplier incoming<br>inspection, cosmetic and attribute defects; export buyers<br>ask for records.|Algiers belt, Bordj Bou<br>Arréridj, Sétif|
|Plastics, packaging and<br>cables (second wave)|Dimensional and visual checks per batch; direct fit with<br>control charts and sampling plans.|Algiers belt, Oran, Sétif|
|Building materials and<br>metal products (second<br>wave)|Batch tests (strength, dimensions) kept as evidence.|Algiers belt, Annaba, Oran|
|Agro-food and beverages<br>(later)|Hygiene and conformity checks at filling, packing and<br>labelling. Food-safety records (HACCP) are outside version<br>1, so this segment waits.|Algiers belt, Sétif, Bordj<br>Bou Arréridj|



Four large production wilayas (Tizi Ouzou, Béjaïa, Constantine, Batna) are not in the table and are added once the first interviews show where demand is. The launch is sequenced by region so that early plants are close enough for on-site onboarding (§ 11.1).

### **3.4 Standards, regulation and hosting rules**

|**Topic**|**What applies**|**Consequence for the product**|
|---|---|---|
|ISO 9001|ISO 9001:2026 (sixth edition) was published on<br>16 September 2026 and replaces the 2015<br>edition. A three-year transition applies and<br>existing certificates remain valid meanwhile.<br>[V]|Clause references in this document follow the<br>2015 numbering and will be re-mapped to the<br>2026 text. Workflows and terminology are<br>configurable.|



7

Crucible Product Specification and Business Plan

December 2026

|Sampling and SPC<br>standards|ISO 2859-1 (attribute sampling by AQL; its<br>third edition of January 2026 replaces the 1999<br>text and adds skip-lot procedures), ISO 7870<br>series (control charts) and ISO 22514 series<br>(process capability). [V]|AQL tables and control-chart constants are<br>stored as data and tested against the published<br>tables of the edition in force (§ 7.4). The 2026<br>text must be obtained and its tables and<br>switching rules checked before F4 is built (R7).|
|---|---|---|
|Personal data|Law 18-07 of 10 June 2018, amended by Law<br>25-11 of 24 July 2025. Notification to the<br>ANPDP (prior authorisation where risks are<br>manifest), a data protection officer, a register<br>of processing activities and of breaches, an<br>automated operation log, and ANPDP<br>authorisation for transfers abroad. [V]|The data are mostly business records but<br>include staff names and work identifiers, so the<br>law applies. Design measures are in § 7.3. A<br>written ANPDP enquiry is sent as soon as<br>possible (the R1 gate) and counsel confirms<br>the controller and processor roles (R1).|
|ANPDP sector<br>decisions|Decision 03 of 6 May 2026 requires prior<br>authorisation for biometric attendance control.<br>[V]|No biometric login or attendance feature in<br>any version.|
|Cloud hosting in<br>Algeria|The 2018 ARPT specifications require cloud<br>providers to host data centres on Algerian<br>territory. Djezzy launched an Algerian-hosted<br>enterprise cloud in February 2025. [V,<br>secondary sources]|Hosted deployment uses an Algerian data<br>centre. The on-premise option avoids hosting<br>questions altogether (R2).|



## **4 Competitive Landscape**

### **4.1 Comparison**

The main competitor is paper and Excel: free, familiar and sufficient until volume, audit pressure or recurring defects expose their limits (no analysis, no lot traceability, lost sheets). The table compares four software products from public information, next to the planned Crucible. None was tested hands-on; “not found” means the public pages reviewed do not say. The Crucible column describes the planned version 1.

||**Odoo Quality**|**SafetyCulture**<br>**(Mitti)**|**NominalQC**|**Almawarid**<br>**Quality**|**Crucible**<br>**(planned)**|
|---|---|---|---|---|---|
|**Type**|Quality app of an<br>ERP suite: control<br>points, checks,<br>alerts|Cloud app for<br>inspections, audits<br>and corrective<br>actions|Cloud quality app<br>for machine shops:<br>inspections, NCR,<br>CAPA, SPC,<br>calibration|SME management<br>suite (Algeria)|Line inspection,<br>defect tracking<br>and CAPA, first<br>for machined parts<br>and electronics|
|**Price**|Per user, from<br>about USD 31 per<br>month (US list<br>price; regional lists<br>differ) [V]|Free up to 10<br>users; Premium<br>USD 24 per seat<br>per month, billed<br>yearly [V]|USD 59 a month<br>for 5 users, USD<br>99 unlimited, USD<br>249 for several<br>plants; free<br>single-user plan<br>[V]|Free plan and trial<br>mentioned, tiers<br>not published [V]|6,000 to 35,000<br>DZD per month<br>per site|
|**Hosting**|Odoo Online,<br>Odoo.sh or<br>on-premise [V]|Cloud|Not found|Hosted in Algeria<br>[V]|Algerian hosting<br>or on-premise|
|**Arabic and**<br>**French**<br>**Line**<br>**sampling**<br>**inspections**|Both, translated<br>by Odoo [V]<br>Yes: all, random<br>%, periodic or on<br>demand [V]. AQL<br>tables not found|Not found<br>Checklist<br>inspections [V]|Not found; not<br>checked<br>Inspections listed;<br>AQL plans not<br>among the<br>features listed|Both [V]<br>Not found|Both from version<br>1 (right-to-left)<br>A rule per plan:<br>ISO 2859-1 AQL,<br>fixed size, 100% or<br>first piece|
|**Defect,**<br>**NCR and**<br>**CAPA**<br>**chain**|Alerts with root<br>cause, corrective<br>and preventive<br>action tabs [V].<br>NCR disposition<br>and effectiveness<br>check not found|Corrective actions<br>assigned from<br>findings [V]|NCR with<br>dispositions;<br>CAPA with 8D<br>and 5-Why<br>worksheets [V]|Mentioned in its<br>ISO 9001 guide;<br>not on its home or<br>ERP pages|One chain,<br>traceable by lot<br>and work order|



8

Crucible Product Specification and Business Plan

December 2026

|**Control**<br>**charts and**<br>**Cpk**<br>**Offline on**<br>**the shop**<br>**floor**|Core: not found.<br>Add-on (about<br>USD 55) lists SPC<br>[V]<br>Not found|Not found<br>Mobile offline<br>access [V]|SPC with Cp and<br>Cpk listed [V]<br>Not found|Not found<br>Windows desktop<br>version works<br>offline [V]|Planned (Should):<br>¯<br>_X_-R and p, Cp,<br>Cpk, Ppk<br>After the project;<br>on-premise mode|
|---|---|---|---|---|---|
|**Main**<br>**weakness**<br>**for our**<br>**market**|General ERP:<br>per-user pricing,<br>set-up effort;<br>quality limited to<br>checks and alerts|General-purpose<br>inspections; USD<br>billing; no<br>sampling plans<br>found|USD billing;<br>Arabic not found;<br>no local support;<br>few reviews|Quality is one of<br>many modules;<br>depth on line<br>analysis unproven|New entrant<br>without references|



Sources: vendor pricing and documentation pages, Capterra listing for NominalQC, Almawarid guide, Odoo v19 documentation, Les Pépites Tech review of non-conformity tools (Appendix B). French products such as Agilium, TEEXMA and QALITEL cover non-conformities in depth, but no Algerian presence or Arabic interface was found.

**Other low-cost tools.** FactoryQA lists NCR and CAPA management and audits at USD 99 per month for the administrator, USD 59 per general user and USD 15 per view-only user. Intellect is an enterprise platform from USD 26,000 a year, out of any SME range, and is not compared. AQL sampling plans were not among the features listed for NominalQC or FactoryQA. Prices are vendor-listed [V]; neither product was tested, their Arabic support was not checked, and both have few reviews. At the official rate of about 133 DZD per USD, NominalQC’s 5-user plan costs about 7,800 DZD a month and its unlimited plan about 13,200, against 6,000 for Starter and 15,000 for Standard; at the parallel-market rate of about 240 it costs 14,200 and 23,800 (I). So “far cheaper than a foreign platform” holds only at the parallel rate. NCR, CAPA and basic SPC are no longer scarce at SME prices. Against them Crucible differs on pricing and payment in dinars, Arabic and French right-to-left interfaces, Algerian hosting, ISO 2859-1 sampling plans and, after version 1, an offline mode; it does not differ on NCR, CAPA or SPC basics.

### **4.2 Positioning**

Global platforms such as Intellect are complete but priced for companies that can spend several million dinars a year, and their interfaces and support are not designed for Algerian plants. Odoo is the closest functional reference: its control points and quality alerts implement the same inspection logic, but inside a general ERP, and the pages reviewed mention neither AQL sampling tables nor verified-effectiveness closure, and control charts only in a paid add-on. SafetyCulture is strong at checklists but less lot-centric. Almawarid is the closest local competitor: hosted in Algeria, bilingual and, according to its home page, used by 2,643 companies (self-reported, 5 December 2026), which shows that Algerian SMEs buy management software. Its home and ERP pages show no dedicated inspection module, and its breadth is likely to limit depth on sampling, Pareto and control-chart analysis.

Crucible is therefore positioned as the specialist for the production line, built first for machined parts and electronics assembly: configurable for any industry, deeper than a suite module on inspection and defect analysis, far cheaper than an enterprise platform and in the same range as low-cost foreign tools but priced and paid in dinars, and designed for Arabic and French, with an offline mode planned after version 1. CSV import and export and a REST API allow a plant that already runs an ERP or a suite to keep it and add Crucible beside it.

## **5 Users, Roles and Use Cases**

### **5.1 Roles**

|**Role**|**Typical person**|**What they need from the system**|
|---|---|---|
|Quality inspector|Operator or technician who<br>checks samples at a station or at<br>final inspection.|Enter measurements and pass/fail results in seconds on a<br>tablet, with no training manual; see the right plan<br>automatically.|
|Production<br>supervisor|Line or shift leader.|Be told immediately when a lot is held; see the day’s<br>defects by line and shift; receive actions assigned to the<br>line.|



9

Crucible Product Specification and Business Plan

December 2026

|Quality manager|Head of quality or quality<br>engineer.|Define plans, decide dispositions, run root-cause analysis,<br>assign and close CAPA, report to management and prepare<br>audits.|
|---|---|---|
|Action owner|Maintenance, purchasing or<br>production staff assigned a<br>corrective action.|See only their own actions, update status and attach<br>evidence.|
|Auditor (read-only)|Internal, customer or<br>certification-body auditor with<br>limited access.|Browse records and the audit trail and export evidence,<br>changing nothing.|
|Administrator|IT or quality-system owner at<br>the plant.|Manage users, sites, backups and settings.|



Two illustrative personas guide the design: an inspector who must log a defect in under a minute, and a quality manager who spends two days a month assembling a defect report. They are working assumptions, to be validated in the practitioner interviews (§ 11.1).

### **5.2 Permissions**

|**Capability**|**Admin**|**Qual.**<br>**mgr**|**Insp.**|**Superv.**|**Action**<br>**owner**|**Auditor**|
|---|---|---|---|---|---|---|
|Manage users, roles and sites|Yes|–|–|–|–|–|
|Configure master data and defect catalogue|Yes|Yes|–|–|–|–|
|Create and edit inspection plans|Yes|Yes|–|–|–|–|
|Approve inspection plans (not the author)|Yes|Yes|–|–|–|–|
|Run inspections and log defects|–|Yes|Yes|Yes|–|–|
|Open an NCR|–|Yes|Yes|Yes|–|–|
|Decide disposition and release a held lot|–|Yes|–|–|–|–|
|Create and assign CAPA|–|Yes|–|Yes|–|–|
|Update an assigned action|–|Yes|–|Yes|Own|–|
|Close CAPA after effectiveness check|–|Yes|–|–|–|–|
|View dashboards and analysis|Yes|Yes|Yes|Yes|Own|Yes|
|Export reports and evidence|Yes|Yes|–|Yes|–|Yes|
|View the audit log|Yes|Yes|–|–|–|Yes|



Access is also limited by site: a user assigned to one plant never sees another plant’s records unless an administrator grants it. A plant with only one authorised person, which the Starter plan allows, may use the single-approver override: the author may approve a plan, with a reason recorded in the audit log.

### **5.3 Key scenarios**

|**#**|**Scenario**|**Main flow and result**|
|---|---|---|
|**UC1**|Inspect a lot at the<br>line|The inspector selects line, work order and lot. The system proposes the approved<br>plan and applies its sampling rule; for ISO 2859-1 it reads the sample size from the<br>lot size. The inspector enters measurements and pass/fail marks; a value outside its<br>limits is flagged at once. When all units are checked, the system compares defective<br>units with the acceptance number and proposes accept or reject, and the inspector<br>signs. _Result:_ a time-stamped inspection record linked to the lot.|
|**UC2**|Handle a critical<br>defect|A failed check offers “Log defect” with type, severity and photo. A critical defect puts<br>the lot on hold and notifies the supervisor and the quality manager. The quality<br>manager opens the NCR, records containment, chooses a disposition (rework, scrap,<br>concession, return to supplier) and starts the CAPA form with a 5 Whys list and<br>optional cause categories. Actions receive owners and due dates. After the<br>verification period the manager checks whether the defect recurred and closes the<br>CAPA with PIN re-authentication. _Result:_ a complete 8D-style record, visible from<br>the lot. A real verification period outlasts the project, so the demonstration shows<br>the effectiveness check on back-dated seed data.|



10

Crucible Product Specification and Business Plan

December 2026

|**UC3**|Prepare for an ISO<br>9001 surveillance<br>audit|The quality manager selects a period and a product family. The system produces the<br>nonconformity and corrective-action report with closure status and effectiveness<br>evidence, plus the monitoring results. The auditor reviews records and the audit trail<br>with read-only access. _Result:_ audit evidence generated within the two-minute target<br>of § 12.2.|
|---|---|---|
|**UC4**|Review a supplier lot<br>(Could)|The incoming inspector records an incoming inspection. A rejection opens an NCR<br>tied to the supplier. The system issues a supplier corrective-action request as a PDF<br>and updates the supplier score. _Result:_ supplier performance is measured, not<br>remembered.|
|**UC5**|Configure and<br>approve an<br>inspection plan|A quality manager or administrator creates a plan for a product and stage:<br>characteristics (pass/fail or measured with limits), sampling rule, frequency and<br>failure instruction. A second authorised user approves it; in a plant with a single<br>authorised person, the administrator approves with a recorded reason. Later edits<br>create a new version, and every inspection stays pinned to the version it used. _Result:_<br>an approved, versioned plan configured entirely through the interface, with no<br>industry-specific code.|



## **6 Product and Functionalities**

### **6.1 Product overview**

Crucible is a multi-user web application with a responsive management interface for plant PCs and a simplified, touch-friendly shop-floor interface for tablets. Users record inspections against approved plans, log defects, manage nonconforming lots, follow corrective actions and review results through dashboards and reports. The system records information and performs defined calculations; acceptance, disposition and closure are always confirmed by an authorised user.

**Design principle: configurable and industry-agnostic.** The software knows nothing about the industry it serves; it is told what to check, where, how often and what counts as a failure. Products and families, characteristics and tolerances, check types, defect codes and categories, severities, sampling rules, frequencies, failure rules and terminology are configuration data held in the database. No sector-specific field, workflow or label is hard-coded, and a new industry is onboarded by configuration, not by development. Optional industry packs (§ 6.3) are pre-built configurations, never forks of the product.

**First market.** Agnostic architecture is not the pitch. Version 1 is configured, demonstrated and sold first to two kinds of plant: precision-machined parts, and electronics and accessories assembly. These are the two sectors of the plants that answered the team’s request for a partner, and they need different things: machining needs first-piece approval, measured characteristics, gauges and measuring-machine results; electronics needs attribute sampling and cosmetic defect catalogues. Both run on the same code, which is what objective O7 demonstrates.

### **6.2 Version 1: committed scope**

Priorities follow MoSCoW. Only Must items are committed for the Week-14 demonstration. Should items are built in the order listed once every Must item meets its definition of done, and Could items start only after that. Each definition of done is deliberately narrow: it states what is shown in the demonstration, and fuller versions follow after the project.

|**#**|**Feature**|**Definition of done**|**Priority**|
|---|---|---|---|
|**F1**|Authentication and<br>roles|Login by work ID and password (Argon2id) with lockout after repeated<br>failures. The six roles of § 5 are enforced on every API call and by site, and<br>a user may hold several roles. A PIN, separate from the password, signs<br>inspection decisions, with a fast user switch by badge number on a shared<br>tablet. Password reset by the administrator only. No biometrics.|Must|
|**F2**|Master data|Create, edit and deactivate sites, lines and stations, shifts, products and<br>families, lots and work orders, suppliers, units and a defect catalogue (code,<br>category, default severity). Records are deactivated, never deleted. CSV<br>import of products, work orders and lots with a row-level error report. All<br>lists and terms are configurable and none is specific to one industry.|Must|



11

Crucible Product Specification and Business Plan

December 2026

|**#**|**Feature**|**Definition of done**<br>i|**Priority**|
|---|---|---|---|
|**F3**|Inspection plan<br>builder|A plan per product and stage (incoming, in-process, final). Characteristics<br>are attribute (pass/fail) or variable (LSL, USL, unit), with a photo-on-fail<br>option and a failure instruction. One sampling rule per plan: ISO 2859-1<br>AQL, fixed sample size or 100%. One frequency: every lot, every N units,<br>every N hours, once per shift or first piece of each work order. Versioned; a<br>second authorised user approves before use or, in a plant with only one,<br>the administrator approves with a recorded reason. A started inspection<br>stays pinned to its plan version.|Must|
|**F4**|Inspection execution|Select line, station and lot. The sample size follows the plan’s rule; for ISO<br>2859-1 it is the table row for the lot size, level and AQL, and the table<br>edition is recorded on the inspection. Results are entered per unit, no<br>answer is pre-selected, and out-of-limit values are flagged at once. The<br>system proposes accept or reject; the inspector signs with a PIN and may<br>decide otherwise with a recorded reason. A rejected lot goes on hold.|Must|
|**F5**|Defect logging|Created from a failed check or on its own: defect code, quantity, severity,<br>location on the part, lot, station, shift and up to five photos. A reference<br>such as DEF-2026-0891 is generated automatically.|Must|
|**F6**|NCR and<br>disposition|An NCR (RNC in French) holds containment actions, the affected quantity<br>and the disposition: rework, scrap, use-as-is concession, return to supplier<br>or regrade. A critical defect holds the lot automatically; only a quality<br>manager can release it, with a reason.|Must|
|**F7**|CAPA (one form)|One CAPA form opened from one or more NCRs (for example the same<br>defect three times in a week), with the 8D headings: team, problem,<br>containment, root cause, corrective and preventive actions, verification and<br>closure. Root cause is a free-text 5 Whys list with optional 6M cause tags;<br>a drawn Ishikawa diagram is not part of version 1. Actions have an owner,<br>due date and evidence upload, and an 8D PDF is generated. The quality<br>manager closes the CAPA only after the verification period, when defect<br>counts for the same code and line before and after the fix are shown side<br>by side. The demonstration shows this check on back-dated seed data.|Must|
|**F8**|Notifications and<br>escalation|E-mail and in-app notices for assignments, due dates, held lots and<br>overdue items; escalation after a configurable delay.|Should|
|**F9**|Quality dashboard|Four tiles (open NCRs, held lots, overdue actions, first-pass yield) and a<br>Pareto of defect types, filtered by site, line, product, shift and period. A<br>list of recurring defects shows any defect code at the same station at least<br>three times in 30 days (thresholds configurable). Trend charts by week and<br>month follow if time permits.|Must|
|**F10**|Statistical analysis|¯<br>_X_-R and p control charts with Western Electric rules 1 to 4, shown only<br>after at least 20 subgroups. Cp, Cpk and Ppk with the formula displayed,<br>a stability check first, and a warning when fewer than 25 subgroups are<br>available, when the process is out of control, or when the characteristic is<br>bounded on one side (flatness, position) so that a normal distribution<br>cannot be assumed. np and c charts and a histogram come later.|Should|
|**F11**|Reports and exports|In Arabic or French: a lot inspection report (PDF), an NCR/8D report<br>(PDF) and a period report of nonconformities and corrective actions with<br>closure status for audits (Excel and CSV; PDF if time permits). Excel and<br>CSV export of any list. Every export is written to the audit log. The<br>monthlyqualitysummaryPDFandcustomlayoutsfollowaftertheproject.|Must|
|**F12**|Lot traceability|<br>Search by lot, work order (OF), serial number or supplier lot. One view<br>lists the inspections defects NCR CAPA and release decisions linked to it.|Must|
|**F13**|Audit trail and<br>record integrity|,,,<br>Append-only log of who changed what, when and from which value, with a<br>read-only viewer filtered by user, record and period. Closed records cannot<br>be edited or deleted. The log is exportable for auditors and designed to<br>suorttheoerationlointroducedbthe2025amendmentofLaw18-07|Must|
|**F14**|Languages and<br>layout|pp  p g  y      .<br>Arabic with right-to-left layout, French, and English strings for<br>development. Switch per user; dates, numbers and PDFs follow the<br>language. A one-page NCR sample (embedded font, mixed Arabic and<br>Latin digits, a table) is rendered with the final PDF engine in Sprint 2,<br>before F11 starts, and Arabic terms are reviewed by a quality professional.|Must|



12

Crucible Product Specification and Business Plan

December 2026

|**#**|**Feature**|**Definition of done**|**Priority**|
|---|---|---|---|
|**F15**|Offline mode for<br>inspections|The shop-floor mode caches the user’s plans and master data. Inspections<br>and defects entered offline are queued on the device and synchronised when<br>the network returns, with a visible queue counter. Sync conflicts and<br>tamper-evident timestamps for signed decisions need their own design. A<br>prototype exists, but the feature is built after the Week-14 demonstration.|Should|
|**F16**|Supplier quality|Incoming-inspection score per supplier, supplier corrective-action request<br>(PDF) and supplier list with trends.|Could|
|**F17**|Gauge and<br>calibration register|Gauges with calibration due dates and the characteristics they measure. A<br>gauge past its due date raises a warning when selected in an inspection,<br>the gauge used is stored with the result, and calibration certificates are<br>attached as files.|Should|
|**F18**|Administration and<br>backup|User and settings screens, a scheduled nightly dump of database and files<br>to storage separate from the host, a restore procedure tested once on<br>staging, and configurable data retention (default 5 years, set per customer).|Must|
|**F19**|Data export and<br>read-only API|Read-only REST API with token authentication and CSV export for<br>inspections, results, defects, NCR and CAPA, documented in OpenAPI, so<br>a plant can feed its own analysis tools. Tokens are issued per customer and<br>every call is audited.|Should|
|**F20**|First-article report<br>(FAI-lite)|For a first-piece inspection, a PDF listing each characteristic with its<br>limits, the measured values and the result, signed by the inspector. No<br>ballooned drawing and no customer-specific format in version 1.|Should|
|**F21**|Measuring-machine<br>import|Import of a measurement file (CSV) from a coordinate-measuring machine,<br>mapped to the characteristics of a plan. The file format is confirmed with<br>the first plant that owns such a machine.|Could|



### **6.3 Not in version 1**

The calendar is short (§ 15), so the exclusions are stated explicitly. Each deferred item comes with the condition that would bring it forward.

|**Deferred feature**|**Reason and condition for reconsidering**|
|---|---|
|Computer-vision classification of<br>defect photos|Needs hundreds of labelled images per defect type from a real line. Revisit once<br>pilot plants have produced them.|
|Direct links to instruments and<br>PLCs|Hardware, drivers and plant networks vary widely. Revisit when two pilot plants<br>use the same instrument family.|
|ERP connectors (SAP, Odoo,<br>Sage and others)|CSV import and export and a documented REST API come first. Build a<br>connector for an ERP shared by two or more pilot customers.|
|Native mobile application|The installable web app covers tablets. Revisit if camera, scanner or offline needs<br>exceed what browsers provide.|
|Supplier self-service portal|Requires external accounts and a stronger security review. Revisit once F16 is in<br>use.|
|Document control, internal audit<br>planning and management<br>review|These belong to a full quality-management suite. The product stays focused on<br>the production line and links to documents. Document control is the capability<br>buyers of quality software rate most often, so a controlled-documents register (title,<br>version, approver, date) is reconsidered if two interviewed plants name it a<br>purchase condition.|
|Measurement system analysis<br>(Gauge R&R) and customer<br>approval packages (PPAP,<br>ballooned drawings)|Needed by some customers of machined parts. Revisit when a plant names one as<br>a condition of supply.|
|FMEA and control plans|Valuable for automotive-type customers. Revisit if the IATF 16949 segment asks<br>for them.|
|Customer-complaint and returns<br>module|Adjacent workflow that would reuse NCR and CAPA. Revisit after the core<br>workflow is validated.|
|Biometric login and attendance|Excluded by design: ANPDP Decision 03 of 2026 requires prior authorisation.|



**Optional extensions.** These are started only if time permits after every Should item is done.

13

Crucible Product Specification and Business Plan

December 2026



<!-- Start of picture text -->
Approved in- Inspection: fail Defect logged: NCR opened, lot<br>on hold, dispo-<br>spection plan sample and measure type, severity, photo<br>sition decided<br>all checks pass<br>Lot accepted, CAPA form:<br>record kept 5 Whys, 8D report<br>yes CAPA actions:<br>Closed and signed Effective?<br>owner and due date<br>no<br><!-- End of picture text -->

**Figure 1:** From inspection plan to a verified corrective action

|**Extension**|**Description**|
|---|---|
|Industry packs|Importable templates that pre-configure plans, defect catalogue and severities for a<br>sector. The first two are machined parts and electronics assembly, also used as<br>demonstration data (O7). Packs are data, so they add no sector-specific code.|
|Automatic CAPA<br>recommendation|Builds on the recurring-defect list of F9 and proposes opening a CAPA; the list<br>itself is part of F9.|
|Adaptive sampling|Applies the ISO 2859-1 switching rules: stricter inspection after recent rejections,<br>lighter inspection after a long run of good lots.|
|Statistical verification of fixes|Adds a significance test to the before-and-after comparison of F7. With too little<br>production data the CAPA stays open.|



### **6.4 Core workflow and rules**

The central idea is a chain of records, each pointing to the one before it. Nothing is typed twice, and any lot can be followed from plan to closure.

### **6.5 Calculations and quality rules**

|**Area**|**Functional rule**|
|---|---|
|Acceptance sampling|Each plan names one rule. For ISO 2859-1, sample size and acceptance criteria come<br>from lot size, inspection level and the configured AQL, read from a table pinned to its<br>edition; the other rules are a fixed sample size and 100% inspection.|
|Measurement validation|Measurements outside the configured specification limits are flagged and can generate<br>a defect record.|
|Quality indicators|Defect rate, ppm, DPMO where applicable, and first-pass yield, calculated from<br>recorded inspections.|
|NCR and CAPA indicators|NCR closure time, CAPA completion against due dates and recurring defects.|
|Statistical process control|¯<br>_X_-R and p charts, with signals that may indicate process instability, shown after<br>enough subgroups.|
|Process capability|Cp, Cpk and Ppk when sufficient suitable data are available and the process is stable,<br>with warnings otherwise. Cpk is the within-subgroup index and Ppk the overall one;<br>both are labelled on every screen and report.|



14

Crucible Product Specification and Business Plan

December 2026

### **6.6 Traceability to ISO 9001:2015**

The table shows which clause each feature supports. Clause numbers follow the 2015 edition and will be re-mapped to ISO 9001:2026 (§ 3.4). The mapping does not constitute certification or a guarantee of compliance.

|**Clause**|**Topic**|**Crucible support**|
|---|---|---|
|7.1.5|Monitoring and measuring resources|F17 gauge register and calibration warnings (Should).|
|7.5|Documented information|F3 versioned plans with approval; F13 audit trail and locked<br>closed records.|
|8.4|Control of externally provided<br>products|F16 incoming inspection and supplier corrective-action request<br>(Could).|
|8.5.2|Identification and traceability|F12 lot view linking inspection, defect, NCR and CAPA.|
|8.6|Release of products|F4 signed accept or reject decision; F6 release of held lots by an<br>authorised person.|
|8.7|Control of nonconforming outputs|F5 and F6: identification, hold, disposition and record of the<br>decision.|
|9.1|Monitoring, measurement, analysis|F9 dashboard and F10 control charts.|
|9.3|Management review inputs|F11 monthly summary of nonconformities, corrective actions and<br>monitoring results.|
|10.2|Nonconformity and corrective action|F6 and F7: reaction, root cause, action, verification of<br>effectiveness and retained records.|



## **7 Technical Approach and Non-Functional Requirements**

### **7.1 Architecture and technology choices**

Crucible uses a modular monolith, which avoids the complexity of distributed services while organising the code into modules for inspection, defects, NCR and CAPA, analysis and administration. A React client communicates with a central Django REST API, and PostgreSQL is the system of record. Each customer has a separate instance, either hosted in an Algerian data centre or installed on the plant network. The shop-floor interface is part of the same responsive application.



<!-- Start of picture text -->
Application server (Docker Compose, one host) PostgreSQL<br>records, con-<br>figuration,<br>Django + REST<br>framework audit log<br>Browser clients<br>Nginx modular monolith:<br>React + TypeScript<br>HTTPS reverse business logic,<br>desktop and tablet,<br>proxy authentication,<br>optional PWA<br>scheduled<br>commands Protected<br>file storage<br>photographs and<br>documents<br><!-- End of picture text -->

**Figure 2:** Logical architecture of one deployment (one host per plant, or one hosted instance)

|**Layer**|**Choice**|**Rationale and constraint**|
|---|---|---|
|Web client|React with TypeScript; right-to-left<br>layout through CSS logical properties;<br>optional PWA installation for the<br>shop-floor mode.|Typed components, a large ecosystem and one code<br>base for desktop and tablet, without a separate<br>mobile application.|
|Backend|Python 3.12 with Django and Django<br>REST Framework; OpenAPI<br>documentation.|Mature authentication, permissions, ORM and<br>migrations. The built-in admin speeds up<br>master-data screens; NumPy and SciPy support<br>control charts.|
|Database|PostgreSQL 16.|Transactions, constraints, row-level audit and<br>JSONB for flexible, configuration-driven<br>measurement payloads.|



15

Crucible Product Specification and Business Plan

December 2026

|Scheduled operations|Django management commands run<br>by the host scheduler.|Periodic tasks without a message broker or<br>background-worker infrastructure.|
|---|---|---|
|Files|Protected application-managed<br>directory outside the web root.|Defect photographs and supporting documents;<br>metadata and references in the database.|
|PDF reports|HTML to PDF with WeasyPrint and<br>an embedded Arabic font.|Correct Arabic shaping and right-to-left tables. No<br>source shows Arabic PDF quality in any quality tool,<br>so this is validated early with a one-page NCR<br>sample in Sprint 2, before F11 starts (F14).|
|Charts|ECharts for display; all calculations in<br>the backend.|One authoritative calculation path, testable against<br>reference values.|
|Authentication|Django session authentication with<br>secure cookies and Argon2id hashing.|Suits the browser application; shared tablets switch<br>between individual accounts.|
|Deployment|Docker Compose with Nginx and TLS;<br>one deployment per customer.|Supports hosting in an Algerian data centre or<br>installation on the plant network.|
|Quality pipeline|GitHub Actions: linting, unit and API<br>tests, build, dependency vulnerability<br>scan.|Every merge is tested; a staging server mirrors<br>production.|
|Integration points|CSV import and export, read-only<br>REST API (F19), SMTP; LDAP as a<br>later option.|Lets a plant keep its ERP and add Crucible beside<br>it.|



### **7.2 Non-functional requirements**

|**#**|**Area**|**Requirement and how it is tested**|
|---|---|---|
|**NF1**|Performance|On a low-resource reference PC and a staging server with 30 concurrent users, 95% of<br>list and form requests complete within 2 seconds and an inspection result is saved<br>within 1 second [A]. Measured with a documented dataset.|
|**NF2**|Availability|Monitored in staging and pilot environments. No production availability SLA is<br>committed during the project; a hosted-service target is set once the hosting<br>environment is validated.|
|**NF3**|Backup and recovery|Database records and uploaded files are backed up together to storage separate from<br>the application host. Initial objectives: recovery point of 24 hours and recovery time<br>of four hours, to be validated in the deployment environment.|
|**NF4**|Security|Target OWASP ASVS level 2 for the web application and API (§ 7.3).|
|**NF5**|Usability|A new inspector completes a first inspection after 30 minutes of explanation. Logging<br>a defect takes five taps or clicks or fewer. Touch targets of at least 44 px on tablets.|
|**NF6**|Accessibility|WCAG 2.1 level AA contrast and keyboard operation on desktop screens. Colour is<br>never the only signal for severity.|
|**NF7**|Localisation|Complete Arabic (right-to-left) and French interface, with no mixed-direction layout<br>defects on any screen used in UC1 and UC2.|
|**NF8**|Browser and device<br>support|Current and previous versions of Chrome, Edge and Firefox; Android tablets from 8<br>inches and supported Windows versions; a low-resource reference PC for performance<br>testing.|
|**NF9**|Operating cost|Memory, processor and storage use of one tenant stack are measured on staging with<br>seed data in Sprint 4. The result replaces the assumed hosting cost of 3,000 DZD per<br>customer-month (§10.1).|



Offline tolerance, data retention and auditability are specified in F15, F18 and F13, and test coverage in § 7.4.

### **7.3 Security, privacy and legal compliance**

Crucible holds business records, not medical or financial data. It still stores personal data of staff (names, work e-mail addresses, badge numbers and a trace of who did what), so Law 18-07 as amended applies (§ 3.4). The following measures are designed in from the start.

16

Crucible Product Specification and Business Plan

December 2026

|**Area**|**Measure**|
|---|---|
|Data minimisation|Only work-related personal data are stored: name, role, work e-mail, work phone and<br>badge number. No national ID number, staff photo, biometrics or location tracking.<br>Product photos are checked to avoid capturing faces where possible.|
|Controller and<br>processor roles|The customer is expected to be the controller of its staff data and the project acts as<br>processor when it hosts. Written processing terms form part of the contract. Counsel must<br>confirm this reading (R1).|
|Declarations and DPO|The project declares its own processing to the ANPDP before any public release.<br>Customers declare theirs, and a ready-to-use processing description and register export are<br>provided. An outsourced part-time data protection officer is budgeted at 150,000 DZD in<br>Year 1, within a 150,000 to 300,000 DZD yearly range reported by a specialist outlet.|
|Data location|Hosted data stay in an Algerian data centre. The application calls no foreign analytics,<br>font, map or e-mail service, which avoids the ANPDP authorisation required for transfers<br>abroad.|
|Breach handling|A written incident procedure with contact points and a log exists before the first pilot. The<br>2025 amendment introduces the concept of personal-data breach and a breach register; one<br>secondary source gives a five-day notification period, which counsel is asked to confirm<br>(R1); the procedure plans for five days until counsel says otherwise.|
|Access control|Role-based and site-level permissions are enforced on every API operation and data query.<br>Each customer’s data is held in a separate deployment and database. Automated tests<br>verify that users cannot reach records outside their sites. Sessions expire after a<br>configurable period of inactivity.|
|Transport and storage|TLS 1.2 or higher; Argon2id password hashing; encrypted backups; secrets in environment<br>variables or a vault, never in the repository.|
|Uploads|Allowed types and size limits, content-type verification, and files served from a separate<br>path with a download header.|
|Application hardening|Login rate limiting, framework CSRF and XSS protection, parameterised queries,<br>dependency scanning in CI, a security review before the pilot and a penetration test in<br>Week 12.|
|Records integrity|The append-only audit log of F13 records user, timestamp, entity, action and previous and<br>new values. Closed records are protected against ordinary modification, and any authorised<br>correction is recorded as a new event. Database and backup access are restricted.|



### **7.4 Testing and quality strategy**

A quality tool must itself be trustworthy: a wrong sample size or control limit leads a plant to a wrong decision, so calculations are tested harder than screens.

|**Level**|**Approach**|
|---|---|
|Unit tests|Workflow state machines, permission rules, indicators and unit conversions, with at least<br>70% coverage of domain logic (sampling, indicators, control charts, workflow rules).|
|Reference validation|AQL lookups compared cell by cell with the published tables of the ISO 2859-1 edition in<br>force (2026), once the team has the text; until then screens and reports mark the values as<br>“to be verified” and the edition is stored on every inspection. Control limits, Cp and Cpk<br>compared with a NumPy or R computation on the same data and with textbook worked<br>examples.|
|API tests|Every endpoint tested for successful operations, validation errors and forbidden access by<br>role and site.|
|End-to-end tests|Playwright scripts for UC1 and UC2 in Arabic and French, on desktop and tablet layouts.|
|Configurability tests|The two industry configurations of O7 are created through the interface and run through<br>UC1 and UC2 without code changes.|
|Offline tests|If F15 is implemented: complete an inspection without connectivity, reconnect and verify<br>that records are neither lost nor duplicated.|
|Performance|Common operations measured on staging with representative data and concurrent users<br>(NF1).|
|Usability|Sessions with at least 5 inspectors, or students playing inspectors, on real forms. Metrics:<br>task success and time to log a defect.|
|Security|Dependency scanning, framework security checks, manual review of authentication and<br>authorisation, and security testing before the pilot.|



17

Crucible Product Specification and Business Plan

December 2026

Acceptance

Each definition of done in § 6.2 is a test case reviewed by the QA owner before the feature is marked finished.

### **7.5 Deployment and operations**

- **Environments:** development, staging and production. Staging is used for demonstrations, integration testing and pilot validation.

- **Hosted deployment:** each customer receives a separate deployment in an Algerian data centre, with its own database, protected file storage, availability monitoring and backups.

- **On-premise deployment:** installation on a server within the customer’s plant network using Docker Compose, with an installation guide, backup script and update procedure. A designated local administrator or the project support team maintains it.

- **Updates and support:** updates are tested in staging before deployment. Support documentation and an inspector guide are provided in Arabic and French.

## **8 Brand Identity**

**Name.** The product is named Crucible. A crucible is the vessel in which metal is melted and tested, and the word also means a severe test: both senses fit a product whose purpose is to test, verify and prove quality. It is a single English word, neutral with respect to industry and country (§ 6), and no product with this name was found in quality, inspection or manufacturing software during the team’s screening. The screening used web search only and is not a legal clearance.

#### **Outstanding.**

- **Clearance (owner: the documentation lead, § 14):** before any public use, search trademark registers (EUIPO, WIPO, USPTO and the Algerian INAPI) and confirm a usable domain name. Known same-word uses to review are a defunct specialty-steel maker, whose marks are mostly in metal goods, and a code-review tool whose support ends in 2028.

- **Logo and visual identity:** not yet designed. They should work on screen, in PDF reports and on printed leaflets, with sufficient contrast (NF6), and read well in Arabic and French.

## **9 Business Model and Financial Projections**

Crucible is a business-to-business product: customers are plants, not individuals. All amounts are in Algerian dinars (DZD) and exclude VAT, which is added at 19% on invoices issued by a VAT-registered company. The financial plan describes what happens if the product is carried beyond the academic project.

18

Crucible Product Specification and Business Plan

December 2026

### **9.1 Revenue streams and pricing**

|**Plan**|**Price per**<br>**month**|**Included**|**Typical**<br>**customer**|
|---|---|---|---|
|**Starter**|6,000 DZD|1 site and up to 5 named users. Inspections with a<br>sampling rule per plan, defect log, NCR and<br>disposition, CAPA on one form with owner, due date<br>and effectiveness check, lot traceability, basic<br>dashboard, PDF and Excel reports, audit trail, Arabic<br>and French interface (F1 to F7, F9, F11 to F14, F18).|Small plant<br>starting to digitise|
|**Standard**|15,000 DZD|Starter plus up to 25 users, notifications, control charts<br>and capability, gauge register, first-article report,<br>read-only API and data export, and offline mode once<br>released (F8, F10, F15, F17, F19, F20). Each Should<br>item is available from the release that ships it.|Plant preparing for<br>or maintaining<br>ISO 9001|
|**Business**|35,000 DZD|Standard plus up to 3 sites and 100 users, supplier<br>quality, measuring-machine import and priority<br>support (F16, F21).|Multi-site group or<br>exporter|
|**On-**<br>**premise**<br>**option**|Priced after<br>the first pilot|Installation on the plant network, with update and<br>support, as an add-on to any plan. The price waits<br>until a pilot has measured the installation and update<br>effort.|Plant that keeps<br>data on its own<br>network|
|**Onboarding**<br>**and pilot**|40,000 DZD,<br>once, paid up<br>front|Setup, import of products and defect catalogue, plan<br>configuration with the quality manager, one day of<br>on-site training and a three-month pilot of the chosen<br>plan. The yearly subscription starts when the pilot<br>ends.|Every new<br>customer|



Subscriptions are billed yearly by invoice and bank transfer. Online CIB and Edahabia payment may be added later; it needs a local entity, a bank agreement and SATIM approval, which sources put at one to three months. The pilot is paid. The one source found on the subject, a 2021 anecdote, reports that unpaid pilots rarely turn into contracts and that paid ones convert far better; a plant that pays has also decided to use the tool. Crediting the 40,000 DZD against the first yearly invoice is an option that costs 40,000 DZD per conversion. At 133 DZD per USD, Starter and Standard are about USD 45 and USD 113 a month, in the range of low-cost foreign tools such as NominalQC (USD 59 to 99 a month for a team; § 4), so the price advantage lies in dinar pricing and bank-transfer payment more than in the amount. Local suites are cheaper still: an integrator comparison lists Odoo offers from about 1,400 DZD a month, and mid-range suites start near 25,000 [V, secondary]. The three price points are therefore hypotheses for the interviews to test, not findings. Prices exclude VAT of 19%, which is added only if the seller is a VAT-registered company. The blended average of 14,850 DZD per month, rounded to 15,000, assumes 35% Starter, 50% Standard and 15% Business. Starter was moved to include CAPA and traceability because clause 10.2 of ISO 9001 asks for corrective action and 73% of software buyers rate CAPA highly [V]; the consequence is that Starter earns only a 50% gross margin at the assumed hosting cost (§ 10.1).

### **9.2 Three-year revenue forecast**

Two cases use the same prices and cost rules. The **base case** is the earlier conservative case: 6, 23 and 60 paying customers at year end. The **stretch case** is the earlier plan: 6, 40 and 120. The notes found no benchmark for pilot conversion or customer counts in this market, and 40 to 60 customers by Year 3 is the range to test.

19

Crucible Product Specification and Business Plan

December 2026

|**Year**|**Source (base case)**|**Customers**|**DZD per**<br>**customer**|**Revenue**<br>**(DZD)**|
|---|---|---|---|---|
|**1**|Subscriptions (6 paying by year end, 2 on<br>average)<br>Onboarding and pilot fees<br>**Year-1 total**|2<br>6<br>6 at year end|180,000<br>40,000|360,000<br>240,000<br>**600,000**|
|**2**|Subscriptions (23 at year end, 14.5 on<br>average)|14.5|180,000|2,610,000|
||Onboarding and pilot fees<br>**Year-2 total**|17 new<br>23 at year end|40,000|680,000<br>**3,290,000**|
|**3**|Subscriptions (60 at year end, 41.5 on<br>average)|41.5|180,000|7,470,000|
||Onboarding and pilot fees|37 new|40,000|1,480,000|
||**Year-3 total**|60 at year end||**8,950,000**|
|**Year**|**Stretch case**|**Customers at**<br>**year end**|**On average**|**Revenue**<br>**(DZD)**|
|**1**|As the base case|6|2|600,000|
|**2**|34 new customers|40|22|5,320,000|
|**3**|80 new customers|120|80|17,600,000|



Customer counts are net of customers who leave, and onboarding fees are counted on net additions only, which is conservative: pilots that do not convert also pay their fee, and that income is not counted. Net counts hide the selling effort. At 3% monthly churn the base case needs about 6.7, 22 and 52 new paying customers in Years 1 to 3, and the stretch case 6.7, 42 and 109. Average subscription customers are counted by the months they pay, so subscription revenue is lower than year-end customers multiplied by the annual price.

**Legal form.** The auto-entrepreneur regime has an annual turnover ceiling of 5 million DZD and charges no VAT. The stretch case passes the ceiling in Year 2 and the base case stays under it, but a plant cannot deduct VAT from an invoice that has none, so a registered company (EURL or SARL), which charges VAT and pays corporate income tax (IBS), is likely needed from the first paid pilot (R12). An accountant confirms the form. The results in § 9.5 are before tax.

20

Crucible Product Specification and Business Plan

December 2026

### **9.3 Assumptions behind the forecast**

|**Assumption**|**Value used**|**Why it is risky and how it is tested**|
|---|---|---|
|Pilot-to-paid<br>conversion|50% of paid pilots, plus<br>direct subscriptions|No benchmark exists for industrial pilots in this market;<br>the one anecdote found gives 60 to 90% for paid pilots<br>and almost none for unpaid ones. Pilots start after the<br>academic project (§ 11.1), so the rate shows only in the<br>first orders of Months 4 to 9. At 35% the base-case Year-3<br>result falls from 198,000 to 52,000 DZD; at 25% it is a<br>loss of 144,000 DZD. Below 35% the Year-2 plan is cut<br>back (R8).|
|New paying<br>customers|Net: 17 and 37 (base),<br>34 and 80 (stretch) in<br>Years 2 and 3|Three new plants a month in the stretch case needs a<br>partner channel and a dedicated salesperson, and about 4<br>pilots a week. Tracked monthly from Phase 3.|
|Average price|180,000 DZD per year|If most plants choose Starter, the average falls toward<br>72,000 DZD; at 108,000 DZD revenue is 40% lower.<br>Starter earns a 50% gross margin at the hosting cost<br>below.|
|Renewal and churn|Monthly churn 3%,<br>about 70% yearly<br>renewal|Contracts are yearly, so the unknown is the first-renewal<br>rate, seen from Month 13: expected life is 2.0, 3.3 or 6.7<br>years at 50, 70 or 85% renewal (§ 10.1). Above 5% a<br>month the lifetime assumption is unreliable.|
|Hosting cost|3,000 DZD per paying<br>customer-month and<br>1,000 per pilot<br>customer-month, plus<br>150,000 DZD a year fixed|From a virtual machine at 23,900 DZD a month shared by<br>about 8 tenants [V, A]; pilots share one smaller host [A].<br>Measured in Sprint 4 (NF9). At 1,500 and 500 DZD the<br>base case becomes (470,000) DZD in Year 2 and 1,192,000<br>in Year 3; the Year-3 base case breaks even at about 3,360<br>DZD per paying customer-month.|
|Staffing|One salaried person per<br>15 customers at year end,<br>at least two: 2 and 4<br>(base), 3 and 8 (stretch)|Members are students until 2029, so the salaries pay<br>part-time founders or hired staff [A]. Hiring only when<br>contracted yearly revenue covers a person’s loaded cost<br>(900,000 DZD) is the main lever: with one salary fewer in<br>Years 2 and 3 the base result is 160,000 and 1,353,000<br>DZD.|
|Onboarding fee<br>collected|40,000 DZD per<br>customer|The fee may be waived or credited for early customers;<br>each waiver reduces revenue by 40,000 DZD.|



Both cases apply the same cost rules, set out in § 9.5.

### **9.4 Year-1 operating costs**

|**Category**|**Cost (DZD)**|**Share**|
|---|---|---|
|Marketing, itemised in § 11.1|300,000|30%|
|Infrastructure: 150,000 fixed (staging, backups, domain, certificates) plus|240,000|24%|
|hosting of 24 paying and 18 pilot customer-months|||
|Development and administration tools, licences, test devices|120,000|12%|
|Legal and compliance: outsourced part-time data protection officer, with|150,000|15%|
|ANPDP filing support and contract templates assumed included in the quote<br>[A]|||
|Pilot deployment and travel to plants|100,000|10%|
|Contingency|90,000|9%|
|**Year-1 total**|**1,000,000**|**100%**|



Founder salaries are excluded because the team works unpaid during the academic year. Any continuation after Week 14 must include salaries, as § 9.5 does from Year 2; members are students until 2029, so those salaries pay part-time founders or hired staff [A].

21

Crucible Product Specification and Business Plan

December 2026

### **9.5 Years 2 and 3: costs and result**

One set of rules is applied to both cases: one salaried person per 15 customers at year end (at least two) at 60,000 DZD a month in Year 2 and 70,000 in Year 3, employer charges of 25%, hosting as in § 9.3 for every paying and pilot customer, and a contingency of 10% of the other lines.

|**DZD**|**Year 1**|**Year 2 base**|**Year 3 base**|**Year 2**<br>**stretch**|**Year 3**<br>**stretch**|
|---|---|---|---|---|---|
|Salaried staff|0|2|4|3|8|
|Revenue|600,000|3,290,000|8,950,000|5,320,000|17,600,000|
|Salaries (gross)|0|1,440,000|3,360,000|2,160,000|6,720,000|
|Employer social charges (25% of gross)|0|360,000|840,000|540,000|1,680,000|
|Infrastructure and hosting|240,000|805,000|1,956,000|1,194,000|3,683,000|
|Marketing and sales expenses|300,000|600,000|1,200,000|900,000|2,500,000|
|Legal and compliance|150,000|300,000|300,000|300,000|400,000|
|Tools, pilots and other|220,000|240,000|300,000|240,000|500,000|
|Contingency (about 10%)|90,000|375,000|796,000|533,000|1,548,000|
|**Total costs**|**1,000,000**|**4,120,000**|**8,752,000**|**5,867,000**|**17,031,000**|
|**Result before tax**|**(400,000)**|**(830,000)**|**198,000**|**(547,000)**|**569,000**|



The earlier version of this table showed Year-2 and Year-3 results of 238,000 and 3.3 million DZD for the stretch case. They rested on an infrastructure line of 480,000 and 1.2 million, about 1,000 DZD per customer-month, while the gross margin of § 10.1 used 3,000. This version uses 3,000 throughout, adds the cost of hosting pilots, and the results fall accordingly. The sign of the result therefore depends on one unmeasured number, the hosting cost per customer, which is measured in Sprint 4 (NF9). Without hiring triggers the cumulative need by the end of Year 2 is about 1,230,000 DZD in the base case and 947,000 in the stretch case.

Salary estimates are team assumptions for engineers, taken as gross pay and above the national minimum wage of 24,000 DZD per month from January 2026 [V]; they have not been checked against the Algerian software labour market. Employer social contributions are added at 25% of gross pay [V, 2026 rate]; a possible further social-works contribution needs an accountant. The Year-3 results depend on reaching 60 or 120 customers with four or eight staff.

## **10 Unit Economics and Funding**

### **10.1 What one customer is worth**

|**Metric**|**Value**|**How it is obtained**|
|---|---|---|
|ARPA (revenue per account<br>per month)|15,000 DZD|Blended plan mix, rounded (§ 9.1) [A].|
|Gross margin|80% blended|Hosting at 3,000 DZD per paying account-month [A], from<br>a virtual machine at 23,900 DZD shared by about 8 tenants.<br>By plan: Starter 50%, Standard 80%, Business 91%.<br>Support labour is in salaries, not here.|
|Monthly churn|3%|Assumption of § 9.3 [A]; about 70% yearly renewal.|
|Average lifetime|33 months|1_÷_0_._03.|
|LTV (gross margin)|400,000 DZD|15_,_000_×_80%_×_33_._3 months. Kept as the cautious planning<br>figure.|



Contracts are yearly, so what matters is the first-renewal rate. With yearly renewal rate _r_ the expected life is 1 _÷_ (1 _− r_ ) years.

|**Yearly renewal**|**Expected life**|**LTV, blended plan**<br>**mix**|**LTV, Starter**|
|---|---|---|---|
|50%|2.0 years|288,000 DZD|72,000 DZD|
|70%|3.3 years|480,000 DZD|120,000 DZD|
|85%|6.7 years|960,000 DZD|240,000 DZD|



The monthly-churn reading of 400,000 DZD sits between the 50% and 70% rows because it gives no credit for the yearly lock-in. The renewal rate is first observed from Month 13 and is tested at 50, 70 and 85%.

22

Crucible Product Specification and Business Plan

December 2026

### **10.2 What one customer costs**

|**Metric**|**Value**|**Calculation**|
|---|---|---|
|CAC, Year 1 (cash only)|66,700 DZD|(300,000 marketing + 100,000 pilots) _÷_ 6 paying<br>customers. Founder time is not costed.|
|CAC, Year 2 (loaded)|73,500 DZD (base);<br>48,900 DZD<br>(stretch)|(marketing and sales expenses + one salesperson at<br>900,000 DZD with employer charges + hosting of pilots)<br>_÷_ new paying customers, including those that replace<br>churn: 22.2 in the base case and 41.9 in the stretch case.|
|LTV : CAC, Year 2|5.4 : 1 (base); 8.2 :<br>1 (stretch)|400_,_000_÷_73_,_500 and 400_,_000_÷_48_,_900. For Starter<br>alone, with an LTV of 120,000 DZD, the base ratio is<br>1.6 : 1.|
|CAC payback, Year 2|6.1 months (base);<br>4.1 months<br>(stretch)|CAC _÷_ monthly gross profit of 12,000 DZD. Valid for<br>founder-led selling; a benchmark median is far longer.|



These ratios look strong because the price is low and the forecast volume small; they do not mean the business is easy. Visits, trust and onboarding time are the scarce resources: if onboarding takes five person-days [A], the 40,000 DZD fee covers most of its cost, but travel adds to it. The earlier Year-2 CAC of 52,900 DZD divided by net additions and left out pilot hosting; this one divides by every new paying customer. A referral reward of 10% of the first-year subscription (18,000 DZD per partner customer) is not included. Starter does not repay acquisition on its own, which is why the plan mix matters. The first extra point of monthly churn above 3% cuts LTV by roughly a quarter, so retention (§ 12) matters more than the headline ratio. Year-1 CAC is understated because founder time is unpaid, so the loaded Year-2 figure is used for planning.

### **10.3 Funding and runway**

|**DZD**|**Year 1**|**Year 2, base**|**Year 2, stretch**|
|---|---|---|---|
|Revenue|600,000|3,290,000|5,320,000|
|Operating costs|(1,000,000)|(4,120,000)|(5,867,000)|
|**Result**|**(400,000)**|**(830,000)**|**(547,000)**|
|**Cumulative funding required**|**400,000**|**1,230,000**|**947,000**|



Year 1 needs 400,000 DZD, which is what the team has to find now. Revenue is expected in the second half of the year, after pilots convert, while costs start immediately at about 83,000 DZD per month. If revenue is spread over Months 7 to 12, the peak cash need is about 500,000 DZD around Month 6, falling to 400,000 DZD by year end. Annual prepayment by invoice helps, because each paying customer funds a year at once; cheques take 3 to 10 days to clear and large buyers often pay at 30 days, which delays cash further (R15).

Year 2 is a loss in both cases because salaries and hosting grow before revenue does. The levers are to hire the first salaried person only when contracted yearly revenue covers that person’s loaded cost (900,000 DZD), to keep pilots on a shared host, and to measure hosting early (NF9). With one salary fewer in Years 2 and 3 the base case earns 160,000 and 1,353,000 DZD.

Funding will be approached in this order: (1) ENSIA incubation and university support; (2) onboarding and pilot fees and annual prepayments from converted pilots; (3) the Label Startup route, which is upside only: it gives a tax exemption and no cash, requires a registered company, and accepts under 15% of applicants [V, secondary]. A student-venture decree is reported to cover final-year teams of one to five members, which this third-year team of six is not.

23

Crucible Product Specification and Business Plan

December 2026

## **11 Marketing and Growth Strategy**

### **11.1 Phased go-to-market**

Industrial customers buy on trust, references and personal visits, not advertisements. The plan therefore sells directly in a few places first and lets the result of each phase decide whether to continue. Months count from the end of the academic project, expected on 1 January 2027 (§ 15).

|**Phase**|**Scope**|**Activities**|**Exit condition**|
|---|---|---|---|
|**1 (Weeks**<br>**1–4)**|Discovery with<br>plants and<br>practitioners in the<br>Algiers belt|At least 15 interviews in all, including the 5 of<br>the project, with quality practitioners (plant<br>quality staff, ISO consultants), each with a<br>reaction to the three price points; hands-on trial<br>of a reference product; observation of current<br>inspection practice where access allows; recruit<br>up to 6 design partners.|Interview evidence<br>documented and 2<br>letters of intent<br>stating price and start<br>date, or a documented<br>fallback to simulation<br>(R3)|
|**2 (Months**<br>**1–6)**|Up to 6 paid pilots<br>of three months,<br>40,000 DZD up<br>front|Install, train, collect feedback weekly, fix<br>blocking defects and document results as case<br>studies with the plant’s agreement. First<br>inspection within 7 days of go-live.|3 plants using it<br>weekly and at least 2<br>signed orders for the<br>yearly subscription|
|**3 (Months**<br>**7–12)**|Algiers belt, Jijel,<br>Sétif, Bordj Bou<br>Arréridj, Oran|First paid subscriptions, bilingual website,<br>partner programme with ISO 9001 consultants<br>and training centres, trade-fair presence,<br>webinars.|6 paying customers<br>(about 3 converted<br>pilots and 3 direct)<br>and monthly churn<br>below 5%|
|**4 (Year 2)**|National, adding<br>Annaba and other<br>industrial zones|Regional partners, industry associations and<br>chambers of commerce, success stories,<br>on-premise installations for remote plants.|23 customers (base<br>case) or 40 (stretch)<br>and the Year-2 plan<br>on track|



### **11.2 Acquisition tactics and Year-1 budget**

|**Phase**|**Tactic**|**Detail**|**Budget**<br>**(DZD)**|
|---|---|---|---|
|1 to 3|Brand, website and<br>demo|Arabic and French site, 3-minute demo of UC1 and UC2,<br>one-page leaflet and a downloadable NCR and 8D template as<br>lead magnet.|60,000|
|2 to 3|Professional<br>networks|LinkedIn and Facebook content for quality professionals:<br>short explainers on corrective action, Pareto analysis and<br>common sampling mistakes.|50,000|
|2 to 4|Consultant and<br>training partners|ISO 9001 consultants and training centres recommend the<br>product. Referral reward of 10% of the first-year subscription,<br>paid only when the customer pays; the reward itself (18,000<br>DZD at the average price) is not in this budget, which covers<br>materials and joint workshops.|40,000|
|3|Trade fair|Shared stand with the school at an industry fair such as the<br>Foire Internationale d’Alger, with a live tablet demonstration.|80,000|
|2 to 3|Workshops and<br>webinars|Half-day sessions “From Excel to a digital quality record”<br>with chambers of commerce and industrial-zone associations.|30,000|
|2 to 3|Demonstration kit|Two low-cost tablets and printed sample reports for on-site<br>demonstrations.|40,000|
||**Total Year-1**<br>**marketing**||**300,000**|



In line with § 7.3, the project buys no contact lists, sends no unsolicited promotional messages and collects consent on its website forms.

24

Crucible Product Specification and Business Plan

December 2026

## **12 Retention and Success Metrics**

### **12.1 Retention strategy**

|**Lever**|**How it works**|
|---|---|
|Daily value|Inspectors receive their scheduled inspections and record results and defects in<br>seconds. Quality managers see open NCRs, held lots and overdue actions in one<br>place.|
|One connected record|Inspections, defects, NCRs and CAPA live in one system and are traceable by lot,<br>replacing scattered paper and spreadsheets.|
|Evidence on demand|Authorised users generate inspection histories, NCR/8D reports and monthly<br>summaries for internal reviews and external audits.|
|Training and<br>champions|Each plant names a champion who supports colleagues. Onboarding includes one<br>on-site training day (§ 9.1), and short guides are provided in Arabic and French.|
|Data portability|Records and reports export to PDF, Excel and CSV, so customers always keep<br>access to their data.|
|Feedback loop|Inspectors, quality managers and administrators can report difficulties and suggest<br>improvements. Feedback drives the backlog and, through configuration, adapts the<br>product to each plant’s workflow.|



### **12.2 Success metrics**

The targets are initial proposals, to be adjusted after testing with users. Metrics marked W14 are measured in the final demonstration; the others are measured after launch.

25

Crucible Product Specification and Business Plan

December 2026

|**Metric**|**Target**|**Measured by**|**When**|
|---|---|---|---|
|Weekly active inspectors<br>per paying plant|_≥_70%|Named inspector accounts with at least one<br>inspection in the week.|After<br>launch|
|Time to record a<br>nonconformity|_≤_60 s median|Timed usability sessions (O3).|W14|
|Scheduled inspections<br>completed|_≥_95%|Completed inspections divided by those due from<br>plan frequencies.|After<br>launch|
|Median time to close a<br>nonconformity|_≤_10 working<br>days|Opening and closing dates in the NCR log.|After<br>launch|
|Corrective actions<br>completed on time|_≥_90%|Actions closed by their due date divided by<br>actions due.|After<br>launch|
|Closed NCRs with<br>complete record|_≥_95%|Closed NCRs with disposition, root cause and<br>evidence attached.|After<br>launch|
|Repeat occurrences of a<br>defect code after CAPA<br>closure|30% fewer within<br>six months [A]|Defect log, same code and line, before and after<br>closure.|After<br>launch|
|User satisfaction|_≥_80% positive|Five-question survey; positive means 4 or 5 on a<br>5-point scale.|W14,<br>then<br>quarterly|
|Report generation time|_≤_2 minutes|Timed generation of the period report of<br>nonconformities and corrective actions (UC3).|W14|
|Activation|First inspection<br>within 7 days of<br>go-live, in 80%<br>of pilots|Date of go-live against the first signed inspection.|Pilots|
|Pilot-to-order rate|Review below<br>35%|Signed yearly orders divided by pilots completed<br>(R8).|Phase 2|
|First-renewal rate|Tested at 50, 70<br>and 85%|Customers who renew at the first yearly invoice,<br>from Month 13.|Month 13|
|Price acceptance|Share of<br>interviewed<br>plants accepting<br>one of the three<br>price points|Interview log with the price reaction recorded.|Phase 1|



## **13 Risks and Mitigations**

The table lists the risks to development, deployment, security and adoption. R1 to R3 are go/no-go gates: the project does not move to the next phase while they are unresolved.

|**#**|**Risk**|**Lik.**|**Imp.**|**Mitigation**|
|---|---|---|---|---|
|**R1**|Legal and data-protection<br>non-compliance (Law 18-07 as<br>amended)|Medium|High|Gate: written ANPDP enquiry sent and counsel’s<br>written reading of the controller and processor roles<br>obtained (no ANPDP reply deadline exists);<br>processing register and privacy notice; no<br>biometrics (§ 7.3).|
|**R2**|Hosting and deployment<br>constraints|Medium|Medium|Hosting quotes and a test deployment in Sprint 4;<br>on-premise installation as fallback.|
|**R3**|Limited access to real plants<br>and data|High|High|Interviews with quality practitioners, a hands-on<br>trial of a reference product, and a simulated pilot<br>with realistic seeded data when real data are<br>unavailable.|
|**R4**|Resistance to adoption on the<br>shop floor|Medium|High|Simple interface, training, plant champions, and<br>inspectors involved in testing.|
|**R5**|Connectivity problems and<br>low-end devices|Medium|Medium|Tests on a low-resource device, regular backups and<br>a recovery procedure; offline queue (F15) after the<br>project.|



26

Crucible Product Specification and Business Plan

December 2026

|**R6**|Team capacity: six students,<br>about four sprints left<br>including examinations, and<br>13 Must features|High|High|Only Must features are committed, each with a<br>narrow definition of done; weekly burn-down; one<br>owner and one reviewer per feature (§ 14); weekly<br>hours collected; Should items start only when every<br>Must is done.|
|---|---|---|---|---|
|**R7**|Incorrect results, inaccurate<br>records or misread output|Medium|High|Reference validation of calculations (§ 7.4),<br>mandatory fields and input validation, audit log,<br>and results shown as proposals confirmed by a<br>named person.|
|**R8**|Pilot conversion below plan|High|High|Paid pilots, tracked from the first order; below 35%<br>conversion the Year-2 plan is reduced (§ 9.3).|
|**R9**|Competition from low-cost<br>foreign tools (NominalQC,<br>FactoryQA, Mitti) and local<br>suites|Medium|Medium|<br>Focus on sampling rules, defect-to-CAPA<br>traceability, Arabic and French, dinar pricing and<br>Algerian hosting; CSV and API integration;<br>quarterly competitor review.|
|**R10**|Unauthorised access or data<br>exposure, including across<br>sites|Medium|High|Secure authentication, role-based and site-level<br>permissions, separate deployment per customer,<br>activity logs, security testing and an incident<br>procedure.|
|**R11**|Loss or unauthorised<br>modification of records|Low|High|Regular backups, audit trail and tested data<br>recovery.|
|**R12**|Legal entity, tax and VAT:<br>selling needs an invoicing<br>entity, and an<br>auto-entrepreneur issues no<br>VAT and is capped at 5<br>million DZD|Medium|Medium|An accountant is consulted before the first paid<br>pilot; the company is formed when the first order is<br>signed; Label Startup is treated as upside.|
|**R13**|Standards-edition drift: ISO<br>2859-1:2026 and ISO<br>9001:2026 may change tables,<br>switching rules and clause<br>numbers|Medium|Medium|Tables held as data with the edition stored on<br>every inspection; the 2026 text obtained before F4<br>is certified; clause mapping redone.|
|**R14**|Arabic PDF rendering: no<br>source shows it working in any<br>quality tool|Medium|High|One-page NCR sample with the final engine in<br>Sprint 2; fallback of French-only PDFs with an<br>Arabic interface, disclosed to customers.|
|**R15**|Slow settlement: cheques take<br>3 to 10 days and large buyers<br>pay at 30 days|Medium|Medium|Pilot fee up front, yearly prepayment by transfer,<br>invoice on signature.|
|**R16**|Per-customer operating cost<br>and single-host failure: one<br>deployment per customer is<br>costly if a stack is heavy|Medium|High|Resource use measured in Sprint 4 (NF9); pilots on<br>a shared host; tested backup and restore; the<br>hosting price is revised if the measure disagrees.|
|**R17**|Team continuity: one backend<br>owner, and members are<br>students until 2029|Medium|High|A second reviewer per feature, written module<br>notes, the working rules in AGENTS.md, and a<br>handover check at each sprint review.|
|**R18**|Confidentiality of customer<br>data and know-how: partner<br>plants require an NDA before<br>any exchange|Medium|High|NDA signed before any data exchange; synthetic<br>data only in the repository; data kept on the<br>partner’s network or in Algeria; interview notes<br>kept out of the repository.|
|**R19**|Licensing of ISO table content:<br>reproducing standard tables in<br>a commercial product may<br>need a licence (not researched)|Low|Medium|Ask ISO or IANOR before the first sale; store<br>parameters and computed values, not<br>reproductions of the tables.|



27

Crucible Product Specification and Business Plan

December 2026

## **14 Team and Responsibilities**

The six lead roles and the folder ownership of the repository are kept. Three things change: every committed feature has one owner who answers for it, one second builder and one reviewer who is not the author; the load is balanced by estimated person-days; and the documentation lead builds screens as well as documents. Each risk gate has one named owner.

|**Role**|**Member**|**Owns**|
|---|---|---|
|Project lead and<br>product owner|RAHAI Mohamed<br>Abdelhakim|Scope and deferred list (§ 6.3), backlog, milestone reporting, the<br>go/no-go gates (R1 to R3), partner and pilot relations,<br>interviews with the QA lead, the data model (first version, then<br>changes by decision record); builds the plan rules (F3), sampling<br>rules (F4) and traceability (F12).|
|Backend lead|MERAD Ouijdane|REST API and workflow services for F1 and F5 to F7, audit<br>infrastructure (F13), hosting decision (R2), review of<br>data-model changes.|
|Frontend and PWA<br>lead, Scrum Master|ALLALI Bouchra|React application and shop-floor mode: F4 to F6 screens and<br>traceability view, Arabic right-to-left layout (F14), performance<br>budget (R5); runs the sprint ceremonies.|
|UX, documentation and<br>business plan|HAMADACHE Thoraya|Screen design and the F2, F3 and F7 screens, French and<br>Arabic texts (F14), user guide, brand checks (§ 8), sections 9 to<br>12 of this document.|
|QA, security and<br>compliance|BENCHIBANE<br>Mouminat|Test plan and reference validation (R7), interviews and usability<br>tests (R4), security tests, ANPDP enquiry and privacy<br>documentation (R1), definition-of-done checks; builds the<br>read-only dashboard, report and audit screens (F9, F11, F13).|
|Data, analytics and<br>DevOps|RAHMANI Rania|Master-data services (F2), dashboard queries (F9), report and<br>PDF engine (F11), backup (F18), CI, Docker and staging, the<br>Arabic PDF sample, control charts later (F10).|



|**#**|**Feature**|**Owner**|**Second builder**|**Reviewer**|**Days**|
|---|---|---|---|---|---|
|**F1**|Authentication and roles|Merad|Allali|Rahmani|2|
|**F2**|Master data|Rahmani|Hamadache|Merad|4|
|**F3**|Inspection plan builder|Rahai|Hamadache|Merad|6|
|**F4**|Inspection execution (rule types)|Rahai|Allali|Merad|3|
|**F5**|Defect logging|Merad|Allali|Rahmani|5|
|**F6**|NCR and disposition|Merad|Allali|Rahmani|5|
|**F7**|CAPA, one form|Merad|Hamadache|Rahai|7|
|**F9**|Quality dashboard|Rahmani|Benchibane|Allali|4|
|**F11**|Reports and exports|Rahmani|Benchibane|Merad|6|
|**F12**|Lot traceability|Rahai|Allali|Merad|3|
|**F13**|Audit trail and viewer|Merad|Benchibane|Allali|3|
|**F14**|Languages and layout|Hamadache|Allali|Benchibane|4|
|**F18**|Administration and backup|Rahmani|–|Merad|2|
||**Must features**||||**54**|
|**F8,**<br>**F10**|Notifications; control charts|Merad; Rahmani|Allali;<br>Benchibane|Rahmani; Rahai|–|
|**F15,**<br>**F17**|Offline mode; gauge register|Allali; Rahai|Merad;<br>Hamadache|Rahmani; Merad|–|
|**F19,**|Export and API; first-article report|Rahmani;|–; Rahai|Merad; Merad|–|
|**F20**||Rahmani||||
|**F16,**<br>**F21**|Supplier quality; measuring-machine<br>import|Chosen when<br>started|||–|



Estimated work on the Must features, in person-days [E]: Rahai 6, Merad 10.5, Allali 10, Hamadache 11.5, Rahmani 10, Benchibane 6, in total 54. About 3.8 sprints remain from 6 December; at 2.5 productive days per person and week that gives about 57 person-days for six people, so the Must features fit with almost no margin

28

Crucible Product Specification and Business Plan

December 2026

and no room yet for Should items. The weekly hours of each member are not known and are collected at Sprint 2 planning; any week lost removes a Must feature from the demonstration.

The reviewer is never the author. The QA lead cannot sign off her own screens, so Allali checks the definition of done for F9, F11 and F13. Scrum Master duty stays with Allali as in the Scrum agreement; if her frontend load runs over plan, it rotates weekly. Every member also writes tests for their own code and takes one turn in the weekly review of another member’s work. A record of who did what is kept for the individual assessment.

## **15 Milestones**

The fourteen weeks of the first plan are carried by six one-week sprints, as in the Scrum agreement of the repository: each sprint covers two weeks of the plan, and Sprint 0 covers the first four. The calendar below follows that agreement. The date of the final presentation is confirmed with the supervisor; 1 January 2027 is assumed, with the week of 2 January as a reserve.

|**Sprint**|**Dates**<br>**(2026-27)**|**Plan**<br>**weeks**|**Deliverable**|**Risk gate**|
|---|---|---|---|---|
|**0**|21–27 Nov|1–4|Repository, backlog, roles, interview guide,<br>architecture, data model and the specification.<br>Whether CI, staging and the ANPDP enquiry are in<br>place is confirmed by the Scrum Master.|R1 enquiry sent. R3<br>evidence started.|
|**1**|28 Nov–4 Dec|5–6|Authentication, PIN, role and site checks, audit events<br>and F4 working end to end on the agreed data model,<br>presented on 2 December.|R7: ISO 2859-1 table<br>source found.|
|**2**|5–11 Dec|7–8|Defect logging and NCR with disposition (F5, F6):<br>UC1 end to end. Master data and CSV import (F2).<br>One-page Arabic and French NCR sample with the<br>final PDF engine. First round of interviews.|R7 table tests green.<br>R3 evidence.|
|**3**|12–18 Dec|9–10|CAPA on one form with the effectiveness check on<br>seed data (F7), plan builder screens (F3), traceability<br>view (F12), audit viewer (F13), dashboard tiles and<br>Pareto (F9). UC2 end to end.|MVP gate: UC1 and<br>UC2 run on staging.<br>Funding decision point<br>(§ 10.3).|
|**4**|19–25 Dec|11–12|Reports and exports (F11), complete languages and<br>Arabic terminology review (F14), backup and restore<br>(F18), usability test with 5 users, security review,<br>low-end device test, hosting cost measured (NF9).<br>Then Should items in order: F19, F8, F17, F20, F10.|R4 usability. R5<br>low-end device. R10<br>security test. R16<br>hosting measure.|
|**5**|26 Dec–1 Jan|13–14|Fixes, demonstration data for the two configurations<br>(O7), documentation, installer, website and demo<br>video, and the final presentation of UC1 to UC3,<br>reported against §2.5 and §12.2.|Report against<br>objectives.|



The offline mode (F15) and the pilot-conversion signal (R8) come after the project: pilots start once the project ends (§ 11.1), so conversion is read from the first orders, not before Week 14.

## **A Glossary**

|**Term**|**Meaning**|
|---|---|
|**AQL**|Acceptance quality limit: the worst tolerable percentage of defective units, used with ISO<br>2859-1 to choose a sample size and an acceptance number.|
|**Attribute and**<br>**variable data**|Attribute: pass or fail. Variable: a measured value such as weight or length.|
|**CAPA**|Corrective and preventive action: work done to remove the cause of a nonconformity, or of<br>a potential one, and to check that it worked.|
|**Configuration data**|Products, characteristics, limits, defect codes, severities, plans, frequencies and<br>terminology held in the database and edited through the interface, so that no<br>industry-specific logic is hard-coded.|



29

Crucible Product Specification and Business Plan

December 2026

|**Term**|**Meaning**|
|---|---|
|**Containment**|Immediate action to stop a suspect product from moving on, for example putting a lot on<br>hold.|
|**Cp, Cpk, Ppk**|Process capability and performance indices comparing the spread and position of a<br>process with its specification limits; Cpk uses the within-subgroup spread and Ppk the<br>overall spread.|
|**Disposition**|The decision about a nonconforming lot: rework, scrap, use as is (concession), return to<br>supplier or regrade.|
|**DPMO, ppm**|Defects per million opportunities; parts per million defective.|
|**8D**|Eight-discipline problem-solving report used between customers and suppliers, common in<br>the automotive sector.|
|**FAI**|First-article inspection: a check of the first part of a new setup or process, recorded<br>against the drawing.|
|**FPY**|First-pass yield: share of units that pass without rework.|
|**Incoming, in-process**<br>**and final inspection**|Checks of supplier goods, of work during production and of the finished product (IQC,<br>IPQC, FQC).|
|**Industry pack**|An importable, optional set of configuration data for one sector.|
|**Ishikawa, 5 Whys, 6M**|Root-cause tools: a cause-and-effect diagram (not drawn in version 1), a chain of repeated<br>“why” questions, and six cause categories (machine, method, material, manpower,<br>measurement, environment).|
|**NCR, RNC**|Non-conformance report (rapport de non-conformité in French): the record of a product<br>or process that does not meet requirements.|
|**OF**|Ordre de fabrication: the French term for a work order.|
|**Pareto chart**|Bar chart of causes sorted by frequency, used to find the few causes behind most defects.|
|**Tenant**|One customer’s separate deployment: its own database, files and configuration.|
|**PWA**|Progressive web app: a website that can be installed on a device and work offline.|
|**SPC, UCL, LCL**|Statistical process control. Upper and lower control limits are computed from the process<br>itself and are not the specification limits.|
|**ALGERAC, IANOR,**|Algerian accreditation body, national standardisation institute, personal-data protection|
|**ANPDP, ONS**|authority and national statistics office.|
|**MoSCoW**|Priority scheme: Must, Should, Could, Won’t (now).|



## **B Sources**

Web sources were read between 3 November and 6 December 2026. Items marked “headline” were seen as search-result titles and not opened in full. Statements from vendors and consultants are labelled as such in the text.

**Limitations and outstanding checks.** Figures tagged [E] or [A] are team estimates or assumptions. Eight checks remain open: an ONS or CNAS count of manufacturing plants with 20 to 250 staff (to replace the 2,700-plant estimate), counsel’s reading of the controller and processor roles under Law 18-07, two quotes from Algerian hosting providers, the re-mapping of clause numbers to ISO 9001:2026, the purchase and reading of the ISO 2859-1:2026 text, a second reading of the Almawarid ISO 9001 guide, which could not be reopened on 5 December, an accountant’s reading of the legal form and VAT, and the hosting cost per customer measured on staging.

### **Algerian regulation, standards and institutions**

- [1] Gide. Protection of personal data: focus on Algerian regulations (Law 18-07, Law 25-11, ANPDP decisions 2026). https://www.gide.com/en/news-insights/protection-of-personal-data-focus-on-algerian-regulations/

- [2] ILO NATLEX. Law No. 25-11 of 24 July 2025 amending and supplementing Law No. 18-07 of 10 June 2018 (DZA-2025-L-118858). https://natlex.ilo.org/dyn/natlex2/r/natlex/fe/details?p3_isn=107253

- [3] TSA Algérie. Protection de données personnelles: nouvelle obligation en Algérie (ANPDP, data protection officer). https://www.tsa-algerie.com/protection-de-donnees-personnelles-nouvelle-obligation-en-algerie/

- [4] US International Trade Administration. Algeria Country Commercial Guide, Trade Standards (IANOR, ALGERAC). https://www.trade.gov/country-commercial-guides/algeria-trade-standards

- [5] Algérie360. Création de cloud: prestataires doivent implanter data center en Algérie (ARPT, 2018). https: //www.algerie360.com/creation-de-cloud-prestataires-doivent-implanter-data-center-algerie/

30

Crucible Product Specification and Business Plan

December 2026

- [6] AlgeriaTech. Algeria’s first telecom cloud goes live (Djezzy, February 2025). Secondary source. https: //algeriatech.news/?p=19150

- [7] AlgeriaTech. Startup registration and ANPDP data compliance, 2026 (data protection officer cost range). Secondary source. https://algeriatech.news/algeria-ai-council-startup-registration-anpdp-data-compliance2026/

- [8] Upgrowth.dz. Startup Label Algeria (decree 20-254 criteria and benefits). Consultant source. https://www. upgrowth.dz/en/startup-label-algeria

- [9] ZoomAlgérie. Label Startup in Algeria (eligibility, exemptions, acceptance rate). Secondary source. https: //zoomalgerie.com/label-startup-algerie/

- [10] ZoomAlgérie. Taxes of the auto-entrepreneur in Algeria (5 million DZD ceiling). Secondary source. https: //zoomalgerie.com/impots-auto-entrepreneur-algerie/

- [11] CLEISS. Algeria, social security contributions (employer 25% in 2026). https://www.cleiss.fr/docs/cotisations/ algerie.html

- [12] DLA Piper. Data protection laws of the world: Algeria (five-day breach notification; transfers abroad). Secondary source. https://www.dlapiperdataprotection.com/index.html?c=DZ&t=law

### **Algerian industry and quality context**

- [13] Algérie Eco. “Seulement 1000 entreprises sont certifiées ISO” (ALGERAC interview, January 2017). https: //algerie-eco.com/2017/01/24/lalgerie-sapprete-a-integrer-lomc-1000-entreprises-certifiees-iso/

- [14] Algérie360. État des lieux de l’industrie algérienne: l’ONS (Q2 2024 survey). https://www.algerie360.com/etatdes-lieux-de-l-industrie-algerienne-lons-revele-des-chiffres-alarmants/

- [15] Upgrowth.dz. Industry budget 2027 presented to deputies (priority: quality and conformity system). https: //www.upgrowth.dz/actualites/industrie-en-algerie-budget-2027-du-ministere-presente-aux-deputes-plf-2027

- [16] Algérie Eco. Condor present in 18 markets, about 50% of Algerian appliance exports (14 July 2026). Company claim. https://algerie-eco.com/2026/07/14/condor-present-sur-18-marches-et-realise-50-des-exportationsalgeriennes-en-electromenager/

- [17] TSA Algérie. L’Algérie compte plus d’un million de commerçants (commerce register figures, December 2025; production enterprises 374,748). https://www.tsa-algerie.com/lalgerie-compte-plus-dun-million-decommercants-et-274-356-entreprises/

- [18] Radio Algérie. Algeria increases the national minimum wage (SNMG) to 24,000 DZD from January 2026. Headline. https://news.radioalgerie.dz/en/node/75102

- [19] Horizons (APS). Operators registered in the commerce register to December 2025 (production operators: 99,319 legal persons and 275,429 natural persons). https://www.horizons.dz/2025/12/plus-de-24-millions-doperateursinscrits-au-registre-du-commerce-jusqua-decembre/

- [20] Si Mohand Mounir. Journal of Economics and Finance 12(2), 2026 (3,188 ISO 9001 certificates at late 2024, citing IANOR; employer SME counts). Secondary source. https://asjp.cerist.dz/en/downArticle/150/12/2/294288

- [21] Statista. Number of SMEs in Algeria by size (2019). https://statista.com/statistics/1285670/number-of-smesin-algeria-by-size

### **Standards, market and competitors**

- [22] ISO. ISO 9001:2026, edition 6, status “Published”, 16 September 2026. https://www.iso.org/standard/9001

- [23] The Core Solution. ISO 9001:2026 revision guide for small businesses (three-year transition). https://www. thecoresolution.com/iso-9001-2026-revision-small-business-guide

- [24] The Core Solution. ISO 9001:2015 clause 10.2 explained. https://www.thecoresolution.com/clause-10-2-iso90012015-explained

- [25] G2. Intellect QMS pricing. https://www.g2.com/products/intellect/pricing

- [26] Les Pépites Tech. Best non-conformity management software (Agilium, TEEXMA, QALITEL, SafetyCulture). https://lespepitestech.com/blog/2026/02/06/quels-sont-les-meilleurs-logiciels-de-gestion-des-non-conformites

- [27] Almawarid. ISO 9001 in Algeria: complete guide for SMEs (product modules, hosting, customers). https: //almawarid.app/blog/iso-9001-algerie-guide-pme/

- [28] Odoo. Quality control points, version 19.0 documentation. https://www.odoo.com/documentation/19.0/ applications/inventory_and_mrp/quality/quality_management/quality_control_points.html

- [29] Odoo. Continuous product improvement: quality alerts with corrective and preventive action tabs, version 19.0 documentation. https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing/ workflows/continuous_improvement.html

- [30] Odoo. Pricing (US list prices; regional price lists differ). https://odoo.com/pricing

31

Crucible Product Specification and Business Plan

December 2026

- [31] Odoo GitHub wiki. Translations (languages with in-house translators, including Arabic and French). https: //github.com/odoo/odoo/wiki/Translations

- [32] ISO. ISO 2859-1:2026, edition 3, status “Published” (replaces the 1999 edition; adds skip-lot sampling). Preview only; the full text was not read. https://www.iso.org/standard/85464.html

- [33] Almawarid. Home page, client statistics (2,643 companies, self-reported; read 5 December 2026). https: //almawarid.app/

- [34] Capterra. NominalQC listing (features and prices). https://www.capterra.com/p/10053664/NominalQC/

- [35] Software Advice. FactoryQA listing (features and prices). https://www.softwareadvice.com/capa/factoryqaprofile/

- [36] Mitti (SafetyCulture). Pricing (free plan up to 10 users; Premium USD 24 per seat per month, billed yearly). https://mitti.com/pricing

- [37] Odoo Apps. Quality add-on for the Community edition (third-party, USD 54.73). https://apps.odoo.com/apps/ modules/18.0/to_quality

- [38] Capterra. Quality management software pricing guide (share of buyers rating CAPA and document control as important). https://www.capterra.com/quality-management-software/pricing-guide/

- [39] ZoomAlgérie. Odoo in Algeria: integrator prices (offers from about 1,400 DZD a month). Secondary source. https://zoomalgerie.com/odoo-algerie-prix-integrateurs/

- [40] SaaStr. Typical conversion from paid pilot to annual contract in B2B SaaS (2021 anecdote; the only direct source found). https://www.saastr.com/what-is-the-typical-conversion-from-paid-pilot-to-annual-contract-inb2b-saas-2

- [41] Kolonell. Online payments for Algerian businesses: CIB and Edahabia (2026). Secondary source. https: //kolonell.com/en/blog/online-payments-for-algerian-businesses-cib-edahabia-2026

- [42] Université de Saïda. Arrêté 1275 on the student-entrepreneur status (unofficial summary). https://www.univsaida.dz/downloads/incubator/arrete-1275.pdf

Standards cited from the published texts, not reproduced here: ISO 9001 (2015 and 2026 editions), ISO 2859-1 (sampling procedures for inspection by attributes), ISO 7870 series (control charts), ISO 22514 series (capability and performance) and IATF 16949 (automotive quality management).

32

