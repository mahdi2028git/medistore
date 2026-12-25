# Meditoos mother-pack quantities (1405/10/04)

These numbers are package contents, not inventory or a promise to sell. All order API quantities remain **base units** (one complete set or one individual article). No public stock quantity is inferred.

Evidence:
- User-provided *CamScanner 09-12-2026 09.32.pdf*, page 2: primary workshop-1 **بسته بندی مادر** table visually verified. Its 100×100 drape inner count 40 is NOT the mother count; 5×40=200.
- Existing approved photo `frontend/public/media/products/2078834-set.webp`: actual MRI gown/cap/trouser, navy 38g label explicitly 100 sets, agrees with ordinary-set table.
- Authorized Sepidar whole-product BOM snapshot `saba_operator_bom_snapshot`, source date 1405/10/02: exact output with one نایلون120*80 mother bag. Formula/sku references below. This corroborates individual models absent from the source table.
- Generated label PDFs are not independent confirmation; conflicting counts never override primary table or exact BOM. The registered product label's 1/2/3 articles describes an individual product/set, not a mother pack.

| Storefront model | Units in mother pack | Source |
|---|---:|---|
| 2078033 گان بیمار ساده | 150 عدد | primary mother table |
| 2078046 گان بیمار اسلیو (تک) | 100 عدد | BOM 3010027 / 51009 |
| 2078074 شلوار بیمار اسلیو | 100 عدد | primary mother table; generated label 200 not used |
| 2078084 کلاه بیمار | 1000 عدد | primary 40×25 |
| 2078097 شان دولایه 100×100 | 200 عدد | primary 5×40 |
| 2078103 شان دولایه 80×80 | 100 عدد | primary |
| 2078107 شان دولایه 150×160 | 80 عدد | primary |
| 2078110 شان دولایه 60×60 | 400 عدد | primary |
| 2078115 شان دولایه 120×120 | 100 عدد | primary |
| 2078798 روبالشی 50×70 | 500 عدد | BOM 3050001 / 54101 |
| 2078814 ملحفه کشدار 120×220 | 150 عدد | BOM 3060001 / 54003 (not 80×220) |
| 2078834 ست گان کلاه شلوار بیمار | 100 ست | primary + actual approved photo |
| 2078884 ست اسلیو | 50 ست | primary |
| 2078890 ست نوزاد | 100 ست | primary |
| 2078894 ست اطفال | 100 ست | primary |
| 2078895 ست نوجوان | نامشخص | no exact mother-pack evidence |
| 2078897 ست شیردهی | 100 ست | primary |
| 2078915 ست ملحفه کشدار و روبالشتی | 150 ست | primary + BOM 4020002 / 54001 |
| 2078923 ست ملحفه ساده و روبالشتی | نامشخص | do not infer elastic-set count |
| 2078929 ملحفه ساده | 150 عدد | exact BOM 3060005 / 54004, one 120×80 mother bag; generated label 300 not used |
| 2079100 شان پرفوره 60×60 | 400 عدد | primary |
| 2079172 محافظ آستین | نامشخص | no exact source |
| 2079195 گان جراح | 125 عدد | primary |

Manager may enter a confirmed replacement in catalog editor «تعداد در بسته مادر» (positive integer, blank explicitly marks unknown). Only this independent field affects mother-pack display/selection; product registration, orderability, prices and units are unchanged. Existing single-unit orders remain accepted under existing limits. Pack mode converts to exact base units, never partially adds a pack to fit the 1000-base-unit per-product basket cap. Actual stock and final quotation remain subject to review.
