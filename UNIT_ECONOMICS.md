# Unit Economics: TokenCut by Meterline

## Value of a Converted Customer to Meterline
Meterline sells committed-use LLM API capacity at a flat **20% discount off provider list prices** and operates a smart routing gateway. Assume Meterline buys wholesale/committed capacity from upstream providers (or blends routed small-model + wholesale commits) at an effective **35% discount off list price**, passing **20% off list** to the customer and capturing a **15% gross margin on list spend** (which equals **18.75% gross margin on Meterline's billed revenue**: `15 / 80 = 18.75%`).

- **Target mid-market customer:** Spends **$10,000/mo** at list prices (`$6,000/mo` post-optimization list spend -> **$4,800/mo billed by Meterline**, or **$57,600 ACV**).
- **Gross profit per customer:** `$4,800 * 18.75% = $900/mo` (`$10,800/year`).
- **Retention assumption:** 24-month average customer lifetime (annual committed contracts, ~4% monthly churn / net neutral expansion).
- **Customer Lifetime Value (LTV):** `$900/mo * 24 months = $21,600` gross profit LTV (`$115,200` total contract value).
  *(For smaller $3,000/mo optimized-list accounts: `$2,400/mo` billed = `$28,800 ACV`, `$450/mo` gross profit, `$10,800` LTV.)*

## Customer Acquisition Cost (CAC) by GTM Channel
- **Organic Social / Show HN / Community Teardowns ($0 paid media):**
  - Founder/engineer time: ~15 hrs/month valued at `$100/hr = $1,500/mo` + `< $15/mo` LLM intake API cost (strictly capped at `$5/day`) + `$20/mo` hosting/email.
  - At 3 closed customers/month from organic channels: **Blended Organic CAC ≈ $512**.
- **Meterline Warm Pipeline / Outbound Email Tool-Led Outreach:**
  - SDR/AE time (~10 hrs/mo = `$750/mo`) + data enrichment (`$150/mo`) = `$900/mo`.
  - At 2 closed customers/month: **Outbound Tool-Led CAC ≈ $450**.
- **LTV : CAC Ratio:** `$21,600 / $512 ≈ 42:1` (or `~21:1` even at the smaller `$28.8k` ACV tier), paying back CAC in **< 1 month** of gross profit.

## Required Conversion Funnel Math
Let's work backward from a profitable unit economics target (`CAC <= $1,000` including sales engineering call time):
- **Completed Audit -> Report Saved / Email Captured:** **20%**
- **Saved Report -> Qualified >= $1k/mo Savings Lead:** **35%** (so 7% of all completed audits are high-savings leads)
- **Qualified Lead -> Discovery Call Booked:** **25%** (1.75% of all completed audits)
- **Booked Call -> Paying Meterline Customer:** **25%** (0.44% overall audit-to-close rate, ~228 audits per closed customer)

At 228 audits per closed customer (`~$15` total compute + LLM intake cost for 228 audits + `4` discovery calls * 30 min AE time = `~$300` sales time), variable CAC is **~$315** against **$21,600 LTV** — overwhelmingly profitable.

## What Must Be True to Drive $1M ARR in 18 Months
- **Target:** `$1,000,000 ARR` = `$83,333 MRR` billed by Meterline.
- **Required Customers:**
  - At **$57,600 ACV** (`$4,800/mo` Meterline bill): **18 active paying customers** (`18 * $57,600 = $1,036,800 ARR`).
  - Or conservatively blending smaller deals at **$36,000 ACV** (`$3,000/mo` Meterline bill): **28 active paying customers** (`28 * $36,000 = $1,008,000 ARR`).
- **Required Monthly Pipeline Over 18 Months (assuming 3-month sales cycle, 15 effective closing months):**
  - Need **~2 closed customers/month** (`28 / 15 = 1.87/mo`).
  - At `0.44%` audit-to-customer conversion: TokenCut needs **~450 completed audits/month** (`~15/day`) -> `90 saved emails/month` -> `8 booked calls/month` -> `2 closed deals/month`.
- **Key Bottleneck Risk:** If completed audits lean heavily toward hobbyists (`< $50/mo` spend), qualified rate drops from 35% to < 10%. TokenCut mitigates this by routing `< $50/mo` users to self-serve price-drop alerts while prioritizing sales engineering calls strictly for `>= $1,000/mo` audits.
