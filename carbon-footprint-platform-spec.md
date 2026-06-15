# Carbon Footprint Awareness Platform — Technical Specification
## Part 1: Overview, Functional Requirements, Data Models, Onboarding & Calculation Engine

---

## 1. Project Overview

### 1.1 Core Concept
A web application that helps users track their carbon footprint through a **monthly "Carbon Bank Account"** metaphor. Each user receives a monthly carbon credit allowance (a "budget" in kgCO2e). As users log activities (currently: **grocery purchases** and **fuel purchases**), the corresponding CO2e cost is deducted from their balance.

- **Positive balance at month-end** → user earns a virtual tree (added to their personal "forest"), shown on their profile.
- **Negative balance at month-end** → user goes into "carbon debt," which carries over and must be offset by under-spending in future months (no interest/penalty multiplier).
- **At month-end**, every user receives a "Wrapped"-style report — a series of shareable cards summarizing their month, including absurd real-world comparisons (e.g., "Your footprint this month = boiling a kettle 4,000 times").

### 1.2 Out of Scope for MVP (Future Enhancements)
- City-wide / percentile comparisons (requires user base scale)
- Transport modes other than personal fuel (no public transit, flights, etc.)
- Categories beyond groceries and fuel (no electricity bills, shopping, etc.)
- Debt interest / escalating penalties
- Social features (friends, leaderboards, sharing to external platforms)
- Receipt image OCR (deferred — see 1.3)

### 1.3 Input Methods for MVP
Two input methods, both ultimately producing the same internal data structure (a list of line items with quantities):

1. **Structured form entry** — user manually adds line items via dropdowns/forms (e.g., "Petrol — 2 litres", "Cauliflower — 1 kg")
2. **Natural language entry** — user types a free-text sentence (e.g., *"I bought a cauliflower and filled 2 litres of petrol in my bike"*), which is parsed by a lightweight LLM (flash-tier) into structured line items.

> **Note:** Receipt image scanning (OCR) is conceptually part of the long-term vision but is NOT required for MVP. The architecture should however keep the "input parsing" layer abstracted so OCR can be added later without restructuring the core engine. Natural language entry serves as the MVP stand-in for "scanning."

### 1.4 LLM Usage Policy (Critical Constraint)
LLM calls must be **minimized** and restricted to **flash-tier / small models** wherever possible. LLM usage is permitted ONLY for:

1. **Parsing natural-language bill entries** into structured `{item_name, quantity, unit, category}` objects (one call per submission).
2. **Generating personalized suggestion text** for the monthly report (one call per user per month, batched — NOT per transaction).
3. **Generating "absurd comparison" phrasing variation** (optional — can also be done with a static template + lookup table; see Section 5.4. Templates are PREFERRED over LLM calls for this).

All emission factor calculations, balance arithmetic, debt tracking, and tree-growth logic MUST be deterministic code — **never delegate numeric calculations to an LLM**.

---

## 2. Functional Requirements

### FR-1: User Authentication & Onboarding
- FR-1.1: User can sign up with email + password (or a simplified mock-auth for demo purposes — see Section 4).
- FR-1.2: During onboarding, collect the minimum data needed to assign a personalized monthly carbon budget (see Section 4 for exact fields).
- FR-1.3: System calculates and stores an initial `monthly_budget_kgco2e` value based on onboarding inputs, using a deterministic formula (Section 4.3).
- FR-1.4: User can edit their profile inputs later, which recalculates `monthly_budget_kgco2e` from the next month onward (does not retroactively change past months).

### FR-2: Activity Logging
- FR-2.1: User can log a "Grocery Purchase" entry — either via structured form (select item from a predefined list + quantity) or natural language.
- FR-2.2: User can log a "Fuel Purchase" entry — either via structured form (fuel type: petrol/diesel/CNG + litres or amount spent + vehicle type) or natural language.
- FR-2.3: Natural language entries are parsed via LLM into one or more structured line items, each mapped to an emission factor.
- FR-2.4: If the LLM cannot confidently map an item to a known category, the item is flagged as "Unrecognized" and the user is shown a fallback dropdown to manually categorize it (no silent failures).
- FR-2.5: Each logged activity stores: raw input, parsed line items, calculated CO2e per item, total CO2e, timestamp, and category.

### FR-3: Carbon Bank Balance
- FR-3.1: Each user has a `current_month_balance` initialized at the start of each month to `monthly_budget_kgco2e - carried_over_debt`.
- FR-3.2: Every logged activity's total CO2e is subtracted from `current_month_balance`.
- FR-3.3: Balance can go negative — this is allowed and tracked, not blocked.
- FR-3.4: User can view real-time balance, a breakdown by category (groceries vs fuel), and a simple progress visualization (e.g., a bar/gauge showing balance relative to budget).

### FR-4: Monthly Settlement (Cron/Scheduled Job)
- FR-4.1: At the end of each calendar month (or on-demand "simulate month-end" for demo purposes), the system runs a settlement process per user:
  - If `current_month_balance >= 0`: mark month as "Positive", add 1 tree to user's forest, set next month's `carried_over_debt = 0`.
  - If `current_month_balance < 0`: mark month as "Debt", set next month's `carried_over_debt = abs(current_month_balance)`, no tree awarded.
- FR-4.2: Generate the monthly "Wrapped" report data (see Section 5) and store it, marked as "ready to view."
- FR-4.3: Reset `current_month_balance` for the new month per FR-3.1.

### FR-5: Forest / Profile Page
- FR-5.1: Display the user's accumulated trees as a visual grid/garden (each tree = one positive month).
- FR-5.2: Display current carbon debt (if any), current balance, and current streak of positive months.
- FR-5.3: Display a history list of past months with their status (Positive/Debt) and balance value.

### FR-6: Monthly Wrapped Report
- FR-6.1: Present a sequence of "cards" (swipeable/scrollable), each showing one insight:
  - Card 1: Total footprint this month vs budget
  - Card 2: Category breakdown (groceries vs fuel, % split)
  - Card 3: Absurd real-world comparison(s)
  - Card 4: Result (tree earned / debt incurred) with visual
  - Card 5: Personalized suggestion for next month (generated text)
- FR-6.2: Reports are stored and viewable later from a "Past Reports" archive on the profile.

### FR-7: Suggestions Engine
- FR-7.1: After settlement, generate 1–3 suggestions based on the user's highest-emission category this month (e.g., if fuel > groceries, suggest fuel-related tips).
- FR-7.2: Suggestion text generation uses a flash-tier LLM with a tightly constrained prompt (template + user's top category + numeric context), OR a static suggestion bank indexed by category + severity if LLM is unavailable/fails.

---

## 3. Data Models

> Database-agnostic schema description. Use any relational DB (PostgreSQL/SQLite recommended for hackathon simplicity) or a document store — but relational is preferred given the structured, linked nature of the data.

### 3.1 `users`
| Field | Type | Notes |
|---|---|---|
| id | UUID/PK | |
| email | string | unique |
| password_hash | string | or mock for demo |
| name | string | |
| created_at | timestamp | |
| household_size | integer | from onboarding |
| diet_type | enum | `vegetarian`, `eggetarian`, `non_vegetarian`, `vegan` |
| primary_transport_mode | enum | `none`, `two_wheeler`, `four_wheeler`, `public_transport` |
| vehicle_fuel_type | enum, nullable | `petrol`, `diesel`, `cng`, `electric`, `none` |
| monthly_budget_kgco2e | float | calculated at onboarding, editable |
| carried_over_debt | float | default 0 |
| current_month_balance | float | reset monthly |
| current_streak | integer | consecutive positive months |
| total_trees | integer | derived/cached count |

### 3.2 `emission_factors`
Static reference table, seeded at setup time — **not user-editable**.

| Field | Type | Notes |
|---|---|---|
| id | PK | |
| category | enum | `grocery`, `fuel` |
| item_key | string | normalized key, e.g. `cauliflower`, `petrol`, `rice`, `chicken` |
| display_name | string | human-readable, e.g. "Cauliflower" |
| unit | enum | `kg`, `litre`, `unit`, `g` |
| co2e_per_unit | float | kgCO2e per `unit` |
| aliases | string[] / JSON | alternate names for NLP matching, e.g. `["gobi", "cabbage flower"]` |

### 3.3 `activities`
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| user_id | FK → users | |
| input_method | enum | `structured`, `natural_language` |
| raw_input | text, nullable | only for natural_language |
| category | enum | `grocery`, `fuel` |
| line_items | JSON | array of `{item_key, display_name, quantity, unit, co2e_per_unit, co2e_subtotal, unrecognized: bool}` |
| total_co2e | float | sum of line item subtotals |
| logged_at | timestamp | |
| month_period | string | format `YYYY-MM`, used for grouping |

### 3.4 `monthly_records`
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| user_id | FK → users | |
| month_period | string | `YYYY-MM` |
| budget | float | snapshot of that month's budget |
| starting_debt | float | carried over from previous month |
| total_co2e_spent | float | sum of all activities that month |
| ending_balance | float | `budget - starting_debt - total_co2e_spent` |
| status | enum | `positive`, `debt`, `in_progress` |
| grocery_co2e | float | category subtotal |
| fuel_co2e | float | category subtotal |
| report_generated | boolean | |

### 3.5 `wrapped_reports`
| Field | Type | Notes |
|---|---|---|
| id | PK | |
| user_id | FK → users | |
| month_period | string | |
| cards | JSON | array of card objects (see Section 6 in Part 2 for structure) |
| created_at | timestamp | |

### 3.6 `comparison_reference_values`
Static reference table for "absurd comparisons" (Section 5.4).

| Field | Type | Notes |
|---|---|---|
| id | PK | |
| label | string | e.g. "kettle boils", "Eiffel Tower construction" |
| co2e_value | float | kgCO2e equivalent for ONE unit of this reference |
| unit_description | string | e.g. "per boil", "total construction footprint" |
| min_applicable_co2e | float | don't show this comparison for footprints below this (avoids absurd small numbers like "0.003 Eiffel Towers") |
| max_applicable_co2e | float, nullable | optional upper bound |
| phrasing_template | string | e.g. `"Your footprint this month equals {count} kettle boils!"` |

---

## 4. User Onboarding

### 4.1 Fields Collected at Signup
Keep this SHORT (3–5 fields max) — long onboarding kills hackathon demo flow.

1. **Name** (text)
2. **Household size** (integer, 1–10+) — used to scale grocery-related budget slightly (larger households naturally consume more, but per-person efficiency matters more — see formula below)
3. **Diet type** (single-select): Vegetarian / Eggetarian / Non-Vegetarian / Vegan
4. **Primary commute mode** (single-select): None / Two-wheeler / Four-wheeler / Public Transport
5. **Vehicle fuel type** (conditional — only shown if commute mode is two/four-wheeler): Petrol / Diesel / CNG / Electric

### 4.2 Why These Fields
- Diet type → sets a baseline expected grocery emissions range (non-veg diets have higher embedded emissions even at the same spending level)
- Commute mode + fuel type → sets a baseline expected fuel emissions range
- Household size → scales grocery budget (shared groceries) without scaling fuel budget (fuel is typically personal)

### 4.3 Monthly Budget Calculation Formula
This MUST be deterministic and transparent (shown to user in an "About your budget" tooltip).

```
BASE_GROCERY_BUDGET = 60 kgCO2e per person per month   (baseline, vegetarian reference)
BASE_FUEL_BUDGET    = 40 kgCO2e per month               (baseline, two-wheeler petrol reference)

diet_multiplier:
  vegan          -> 0.8
  vegetarian     -> 1.0
  eggetarian     -> 1.15
  non_vegetarian -> 1.4

fuel_multiplier (based on commute mode + fuel type):
  none                -> 0.0
  public_transport    -> 0.5
  two_wheeler petrol  -> 1.0
  two_wheeler cng     -> 0.75
  two_wheeler electric-> 0.3
  four_wheeler petrol -> 2.2
  four_wheeler diesel -> 2.0
  four_wheeler cng    -> 1.6
  four_wheeler electric -> 0.6

grocery_budget = BASE_GROCERY_BUDGET * household_size * diet_multiplier
fuel_budget    = BASE_FUEL_BUDGET * fuel_multiplier

monthly_budget_kgco2e = grocery_budget + fuel_budget
```

> **Implementation note:** Store these constants in a single config file (e.g. `config/budget_constants.json`), NOT hardcoded inline, so they can be tuned without code changes.

---

## 5. Core Calculation Engine

### 5.1 Architecture Principle
The calculation engine is a **pure, deterministic module** with no external dependencies (no LLM, no network calls). It takes structured line items as input and returns CO2e values. This is the most important module to get right and test thoroughly, since everything else depends on it.

```
Input Layer (Structured Form | NLP Parser)
        ↓
   [Structured Line Items: {item_key, quantity, unit}]
        ↓
Calculation Engine (pure function, deterministic)
        ↓
   [Line Items with CO2e + Total CO2e]
        ↓
Persistence Layer (save Activity, update Balance)
```

### 5.2 Calculation Function Signature (pseudocode)
```
function calculateCO2e(lineItems: LineItem[]) -> CalculationResult:
    for each item in lineItems:
        factor = lookupEmissionFactor(item.item_key)  // from emission_factors table
        if factor not found:
            item.unrecognized = true
            item.co2e_subtotal = 0
            continue
        item.co2e_per_unit = factor.co2e_per_unit
        item.co2e_subtotal = convertUnitsIfNeeded(item.quantity, item.unit, factor.unit) * factor.co2e_per_unit
        item.display_name = factor.display_name

    total = sum(item.co2e_subtotal for item in lineItems)
    return { lineItems, total, hasUnrecognized: any(item.unrecognized) }
```

### 5.3 Unit Conversion Rules
For MVP, support only these conversions (keep simple):
- `g` → `kg`: divide by 1000
- `ml` → `litre`: divide by 1000
- `unit` (countable items like "1 cauliflower") → use a fixed average weight lookup per item (stored in `emission_factors` as an additional `avg_unit_weight_kg` field, OPTIONAL — only needed for items commonly counted, like vegetables/fruits/eggs)

If a unit mismatch can't be resolved (e.g., user says "2 cauliflowers" but factor is per-kg with no `avg_unit_weight_kg` defined), flag as `unrecognized` and prompt user for clarification rather than guessing.

### 5.4 Absurd Comparisons — Calculation & Storage Strategy

**Storage:** Use the `comparison_reference_values` table (Section 3.6), seeded with ~10–15 hand-curated entries at setup. Examples (illustrative — research actual figures during implementation):

| Label | co2e_value | Unit Description |
|---|---|---|
| Kettle boil | 0.01 | per boil (~50g CO2e... adjust with real research) |
| Smartphone charge | 0.008 | per full charge |
| Tree absorption | 21 | kg CO2 absorbed per tree per year |
| Plastic bottle production | 0.08 | per 500ml bottle |
| 1 km car drive (petrol) | 0.12 | per km |
| Netflix hour (HD streaming) | 0.036 | per hour |
| Eiffel Tower construction | 8_000_000 | total, one-time (for very high aggregate/lifetime stats only) |
| Blue whale daily food intake (metabolic CO2 equiv) | 200 | per day (illustrative, verify) |

**Calculation logic (deterministic, no LLM needed):**
```
function getComparisons(total_co2e_kg: float) -> Comparison[]:
    eligible = comparison_reference_values.filter(
        ref => total_co2e_kg >= ref.min_applicable_co2e
           and (ref.max_applicable_co2e is null or total_co2e_kg <= ref.max_applicable_co2e)
    )
    selected = pickRandom(eligible, count=2)  // pick 1-2 for variety each month
    for ref in selected:
        count = round(total_co2e_kg / ref.co2e_value, 1)
        text = ref.phrasing_template.replace("{count}", count)
    return [{ text, count, label: ref.label } for ref in selected]
```

**LLM usage here is OPTIONAL and NOT required** — phrasing templates with `{count}` substitution are sufficient and preferred for the "minimize LLM" constraint. An LLM could be used later to add variety to phrasing, but for MVP, static templates with 2–3 phrasing variants per reference (randomly picked) achieve the same "fun" effect at zero LLM cost.

---

*[Continued in Part 2: NLP Parsing Layer, Monthly Settlement Logic, Wrapped Report Structure, UI/UX Guidelines, API Design, and Tech Stack Recommendations]*
# Carbon Footprint Awareness Platform — Technical Specification
## Part 2: NLP Parsing Layer, Monthly Settlement, Wrapped Reports, UI/UX Guidelines, API Design & Tech Stack

---

## 6. Natural Language Input Parsing Layer

### 6.1 Purpose
Convert a free-text sentence like *"I bought a cauliflower and filled 2 litres of petrol in my bike"* into structured line items the deterministic calculation engine (Section 5) can consume.

### 6.2 Architecture
```
User free-text input
        ↓
[Pre-processing: lowercase, strip punctuation]
        ↓
[Local keyword/alias matching against emission_factors.aliases]  <-- TRY THIS FIRST
        ↓
   Found matches for ALL segments? ──Yes──> Skip LLM, build line items directly
        │
        No
        ↓
[Single LLM call (flash-tier) with constrained prompt]
        ↓
[Parse LLM JSON response → structured line items]
        ↓
[Validate each item_key against emission_factors table]
        ↓
   Valid? ──No──> mark unrecognized=true, prompt user for manual category
        ↓
   Yes
        ↓
Pass to Calculation Engine (Section 5)
```

### 6.3 Why the Local-Matching-First Approach
Most demo inputs will be simple ("2 litres petrol", "1 kg rice", "bought tomatoes and onions"). A **simple regex + alias dictionary lookup** can handle these WITHOUT any LLM call:

- Tokenize the sentence into words/phrases
- For each known `emission_factors.item_key` and its `aliases`, check if it (or a close match) appears in the text
- For quantities, use regex patterns to extract numbers near unit words: `(\d+(\.\d+)?)\s*(kg|litre|liters?|l|g|grams?|units?)?`
- If a quantity isn't found near an item, default to `1 unit` (e.g., "I bought a cauliflower" → 1 unit of cauliflower)

**Only fall back to the LLM if:**
- The local matcher finds zero recognizable items, OR
- The sentence structure is too ambiguous (e.g., contains negations, multiple conflicting quantities, conditional language)

This satisfies the "minimize LLM usage" constraint significantly — for a hackathon demo where most test inputs will be straightforward, the LLM may rarely even trigger.

### 6.4 LLM Prompt Design (When Triggered)
Use a **single, tightly-scoped prompt** with a flash-tier model (e.g., Gemini Flash, GPT-4o-mini, Claude Haiku — whatever is configured). Key design principles:

- **System prompt** should include the FULL list of valid `item_key` values (groceries + fuels) so the model only returns keys that exist in the database — prevents hallucinated categories.
- **Output format**: strictly JSON, no prose. Use a response schema/structured output feature if the chosen API supports it.
- **Temperature**: 0 (deterministic-as-possible for parsing tasks)

**Example system prompt template:**
```
You are a parser that extracts purchase items from a sentence.
Valid item keys (grocery): rice, wheat_flour, cauliflower, tomato, onion, potato, chicken, eggs, milk, lentils, ...
Valid item keys (fuel): petrol, diesel, cng

Given the user's sentence, extract a JSON array of items in this exact format:
[{"item_key": "<one of the valid keys above, or 'unknown'>", "quantity": <number>, "unit": "<kg|litre|unit|g|ml>"}]

Rules:
- If no quantity is mentioned for a countable item, use quantity: 1, unit: "unit"
- If the item doesn't match any valid key, use item_key: "unknown" and include the raw text in a "raw_text" field
- Return ONLY the JSON array, no other text
```

**Example user message:**
```
"I bought a cauliflower and filled 2 litres of petrol in my bike"
```

**Expected output:**
```json
[
  {"item_key": "cauliflower", "quantity": 1, "unit": "unit"},
  {"item_key": "petrol", "quantity": 2, "unit": "litre"}
]
```

### 6.5 Error Handling
- If the LLM call fails (network error, timeout, malformed JSON) → fall back to showing the user a structured form pre-filled with whatever the local matcher found, plus a message: *"We couldn't fully understand that — please review and complete the entries below."*
- NEVER block the user or lose their input — always degrade gracefully to manual entry.
- Log all LLM failures for debugging, but don't surface technical errors to the user.

### 6.6 Cost/Call Tracking (Optional but Recommended)
Maintain a simple counter (in a config/stats table or even a log file) of:
- Total natural-language submissions
- How many were resolved by local matching alone (no LLM)
- How many required an LLM call

This is useful to **demonstrate the "low LLM usage" design goal to judges** — e.g., "85% of inputs in our test set were parsed without any LLM call."

---

## 7. Monthly Settlement Logic

### 7.1 Trigger Mechanism
For a hackathon demo, real calendar-based monthly cycles are impractical to demo live. Implement settlement as:

1. **Automatic check**: On each user login/page load, check if the current date has crossed into a new `month_period` (YYYY-MM) compared to their last `monthly_records` entry. If so, auto-trigger settlement for the previous period before showing the dashboard.
2. **Manual "Simulate Month End" button** (demo-only, clearly labeled, perhaps hidden behind a `?demo=true` query param or admin toggle): allows judges/demo presenters to trigger settlement on-demand without waiting for real time to pass.

Both paths call the same underlying `settleMonth(user_id, month_period)` function — there should be ONE settlement function, triggered by two different entry points.

### 7.2 Settlement Function Logic (pseudocode)
```
function settleMonth(user_id, month_period):
    record = getOrCreateMonthlyRecord(user_id, month_period)
    activities = getActivities(user_id, month_period)

    record.total_co2e_spent = sum(a.total_co2e for a in activities)
    record.grocery_co2e = sum(a.total_co2e for a in activities if a.category == 'grocery')
    record.fuel_co2e = sum(a.total_co2e for a in activities if a.category == 'fuel')
    record.ending_balance = record.budget - record.starting_debt - record.total_co2e_spent

    if record.ending_balance >= 0:
        record.status = 'positive'
        user.total_trees += 1
        user.current_streak += 1
        next_month_debt = 0
    else:
        record.status = 'debt'
        user.current_streak = 0
        next_month_debt = abs(record.ending_balance)

    record.report_generated = true
    save(record)

    # Generate Wrapped report (Section 8)
    report = generateWrappedReport(user_id, month_period, record, activities)
    save(report)

    # Prepare next month
    next_period = incrementMonth(month_period)
    next_record = createMonthlyRecord(
        user_id,
        next_period,
        budget = user.monthly_budget_kgco2e,
        starting_debt = next_month_debt
    )
    user.carried_over_debt = next_month_debt
    user.current_month_balance = next_record.budget - next_record.starting_debt
    save(user)
```

### 7.3 Edge Cases to Handle
- **First-ever month for a new user**: `starting_debt = 0`, `record.status = 'in_progress'` until settled.
- **User signs up mid-month**: their first `monthly_records` entry's budget should NOT be prorated for MVP simplicity — give them the full month's budget regardless of signup date. (Document this as a known simplification.)
- **Zero activities logged in a month**: `ending_balance = budget - starting_debt` (i.e., automatically positive unless they started in debt larger than their budget). Wrapped report should handle this gracefully with a "you didn't log anything this month" variant card.
- **Debt larger than next month's budget**: `current_month_balance` can start negative — this is allowed and should display clearly in the UI (e.g., "You're starting this month already $X in debt").

---

## 8. Wrapped Report Structure

### 8.1 Card Data Structure
Each `wrapped_reports.cards` entry follows this schema:

```json
{
  "card_type": "summary | breakdown | comparison | result | suggestion",
  "title": "string",
  "body": "string",
  "visual_data": { /* card-type-specific data for rendering */ },
  "background_theme": "string (optional, e.g. 'green' | 'red' | 'neutral')"
}
```

### 8.2 Card-by-Card Specification

**Card 1 — Summary**
```json
{
  "card_type": "summary",
  "title": "Your {Month} Footprint",
  "body": "You spent {total_co2e_spent} kg CO2e out of your {budget} kg budget.",
  "visual_data": {
    "spent": 145.3,
    "budget": 160,
    "percentage_used": 90.8
  },
  "background_theme": "neutral"
}
```
*Rendering hint:* A circular gauge or bar showing spent vs. budget.

**Card 2 — Category Breakdown**
```json
{
  "card_type": "breakdown",
  "title": "Where it came from",
  "body": "{grocery_pct}% Groceries, {fuel_pct}% Fuel",
  "visual_data": {
    "grocery_co2e": 90.1,
    "fuel_co2e": 55.2,
    "grocery_pct": 62,
    "fuel_pct": 38
  },
  "background_theme": "neutral"
}
```
*Rendering hint:* Simple donut/pie chart, 2 segments only.

**Card 3 — Absurd Comparison(s)**
```json
{
  "card_type": "comparison",
  "title": "Put it in perspective",
  "body": "",
  "visual_data": {
    "comparisons": [
      { "text": "That's like boiling a kettle 1,453 times!", "label": "Kettle boil", "count": 1453 },
      { "text": "Or driving 1,211 km in a petrol car.", "label": "1 km car drive", "count": 1211 }
    ]
  },
  "background_theme": "neutral"
}
```
*Rendering hint:* Large, bold number + icon + short phrase, one comparison per "slide" if doing a carousel, or stacked.

**Card 4 — Result**
```json
{
  "card_type": "result",
  "title": "You're in the green! 🌳" ,
  "body": "You stayed under budget and earned a new tree for your forest.",
  "visual_data": {
    "status": "positive",
    "ending_balance": 14.7,
    "tree_awarded": true,
    "total_trees": 7,
    "current_streak": 3
  },
  "background_theme": "green"
}
```
OR for debt:
```json
{
  "card_type": "result",
  "title": "Over budget this month",
  "body": "You went 22.5 kg CO2e over. This carries into next month — but you've got this.",
  "visual_data": {
    "status": "debt",
    "ending_balance": -22.5,
    "tree_awarded": false,
    "total_trees": 6,
    "current_streak": 0
  },
  "background_theme": "red"
}
```

**Card 5 — Suggestion**
```json
{
  "card_type": "suggestion",
  "title": "For next month...",
  "body": "{generated_or_static_suggestion_text}",
  "visual_data": {
    "focus_category": "fuel",
    "suggestion_source": "llm | static"
  },
  "background_theme": "neutral"
}
```

### 8.3 Suggestion Generation Logic
```
function generateSuggestion(user, record):
    focus_category = record.fuel_co2e > record.grocery_co2e ? 'fuel' : 'grocery'
    severity = record.status == 'debt' ? 'high' : 'normal'

    if LLM_AVAILABLE:
        prompt = buildSuggestionPrompt(focus_category, severity, record)
        try:
            text = callFlashLLM(prompt)  // single call, low token limit (~100 tokens)
        except:
            text = getStaticSuggestion(focus_category, severity)
    else:
        text = getStaticSuggestion(focus_category, severity)

    return text
```

**Static suggestion bank** (fallback, indexed by `category_severity`):
- `grocery_normal`: "Try swapping one non-veg meal for a plant-based one next week — small changes add up."
- `grocery_high`: "Groceries were your biggest contributor this month. Consider planning meals around lentils, beans, and seasonal vegetables — they have a much lower footprint than meat and dairy."
- `fuel_normal`: "Consider combining errands into single trips to cut down on short fuel-heavy drives."
- `fuel_high`: "Fuel made up a large share of your footprint. If possible, try carpooling or public transport for 1-2 days a week — even small shifts reduce your monthly total significantly."

**LLM Suggestion Prompt (if used):**
```
System: You are a friendly sustainability coach. Given a user's monthly carbon data, 
write ONE short (max 2 sentences), encouraging, actionable suggestion focused on their 
highest-emission category. Avoid guilt-tripping language. Be specific and practical.

User: Category: {focus_category}. This month's emissions in this category: {category_co2e} kg CO2e. 
Overall status: {status}. Write the suggestion.
```

---

## 9. UI/UX Design Guidelines

### 9.1 Overall Visual Theme
- **Tone**: Encouraging, not punitive. Avoid red/alarm colors for "debt" — use a warmer amber/orange instead of harsh red where possible, paired with supportive copy.
- **Primary metaphor consistency**: "Bank account" framing for balance (use words like "balance," "budget," "spent," "remaining" — NOT "score" or "points," which feel gamified in a shallow way).
- **Secondary metaphor consistency**: "Forest/garden" framing for rewards (trees, growth, seasons) — visually distinct section from the "banking" dashboard.

### 9.2 Color Palette Suggestions
| Purpose | Color | Notes |
|---|---|---|
| Positive balance / Green status | `#2E7D32` (forest green) | Primary brand color |
| Warning / approaching limit (e.g. <20% budget left) | `#F9A825` (amber) | NOT red — signals caution, not failure |
| Debt status | `#D84315` (burnt orange/red) | Used sparingly, paired with encouraging copy |
| Neutral backgrounds | `#F5F5F0` (off-white/cream) | Earthy, calm |
| Text/dark accents | `#1B1B1B` | |
| Tree/forest accent | `#8D6E63` (earthy brown) | for trunks/soil elements |

### 9.3 Key Screens

**1. Dashboard (Home)**
- Large, prominent "Carbon Balance" display — a gauge or progress bar showing `current_month_balance` vs `monthly_budget_kgco2e`
- Quick-add buttons: "+ Log Grocery" and "+ Log Fuel" (both open the same modal with a category pre-selected)
- A text input field with placeholder: *"Or just type what you bought... e.g. 'bought 2kg rice and filled petrol'"*
- Recent activity list (last 5 entries, with item names + CO2e values)
- If `carried_over_debt > 0`, show a small banner: "You're starting this month with X kg CO2e debt from last month."

**2. Log Activity Modal**
- Tab/toggle between "Quick Type" (natural language) and "Detailed Form" (structured dropdowns + quantity)
- For "Detailed Form": category selector (Grocery/Fuel) → item dropdown (searchable) → quantity input with unit
- After submission, show immediate feedback: "Added 2.4 kg CO2e — Tomato (1kg), Petrol (2L)" with a brief animation (e.g., balance bar visibly decreasing)
- If `unrecognized` items exist, show them with a manual category picker before final confirmation

**3. Forest / Profile Page**
- Visual grid of trees (one per positive month) — simple SVG/illustrated trees, could vary slightly in appearance (different tree types per streak milestones, e.g., every 3rd tree is a different species — nice touch, not required)
- Current streak counter, total trees counter
- Current debt display (if any) in the amber/orange tone, with reassuring copy: "X kg to clear before your next tree"
- "Past Reports" list — clicking opens that month's Wrapped report in card-viewer mode

**4. Wrapped Report Viewer**
- Full-screen, swipeable/scrollable card sequence (mobile-first design — think Instagram Stories layout even on desktop)
- Each card centers its content vertically, large typography for key numbers
- Navigation: dots or arrows to move between cards, "Replay" option
- Final card includes a "Done" button returning to dashboard

### 9.4 Accessibility & Simplicity Notes
- Use real units (kg CO2e) alongside any abstract framing — never hide the actual number behind only metaphors, for transparency.
- Ensure color is never the ONLY indicator of status (pair with icons/text labels) for colorblind accessibility.
- Keep forms short — for the structured grocery/fuel form, max 3 fields per entry (category is pre-selected via the button clicked).

---

## 10. API Design

### 10.1 Endpoint List

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Create user, run onboarding |
| POST | `/api/auth/login` | Authenticate |
| GET | `/api/users/me` | Get current user profile + balance + streak |
| PUT | `/api/users/me` | Update onboarding fields (recalculates budget for NEXT month) |
| POST | `/api/activities` | Log a new activity (structured or natural language) |
| GET | `/api/activities?month=YYYY-MM` | List activities for a given month |
| POST | `/api/activities/parse-preview` | (Optional) Preview NLP parse result before saving — lets user confirm/edit |
| GET | `/api/monthly-records` | List all monthly records for user (history) |
| GET | `/api/monthly-records/current` | Current month's record/balance |
| POST | `/api/settlement/simulate` | (Demo-only) Force-trigger settlement for current month |
| GET | `/api/wrapped-reports/:month_period` | Fetch a specific Wrapped report |
| GET | `/api/wrapped-reports` | List all past reports (summary only) |
| GET | `/api/emission-factors` | List available items for structured form dropdowns (groceries + fuels) |

### 10.2 Sample Request/Response — POST `/api/activities`

**Request (natural language):**
```json
{
  "input_method": "natural_language",
  "raw_input": "I bought a cauliflower and filled 2 litres of petrol in my bike"
}
```

**Response:**
```json
{
  "id": "act_123",
  "category": "mixed",
  "line_items": [
    {
      "item_key": "cauliflower",
      "display_name": "Cauliflower",
      "quantity": 1,
      "unit": "unit",
      "co2e_per_unit": 0.4,
      "co2e_subtotal": 0.4,
      "unrecognized": false
    },
    {
      "item_key": "petrol",
      "display_name": "Petrol",
      "quantity": 2,
      "unit": "litre",
      "co2e_per_unit": 2.3,
      "co2e_subtotal": 4.6,
      "unrecognized": false
    }
  ],
  "total_co2e": 5.0,
  "current_month_balance_after": 142.5,
  "parsing_method": "local_match"
}
```

> Note: `category: "mixed"` handling — if a single natural-language input contains items from BOTH categories (grocery + fuel), either (a) store as one activity with mixed line items and split the CO2e into `grocery_co2e`/`fuel_co2e` contributions during settlement aggregation, OR (b) split into two separate `activities` records at save time, one per category, both referencing the same `raw_input`. **Recommendation: option (b)** — simpler aggregation logic in `settleMonth()`, since each activity has a single `category`.

### 10.3 Sample Request/Response — POST `/api/settlement/simulate`

**Request:** (no body needed, acts on current user + current month)

**Response:**
```json
{
  "settled_period": "2026-06",
  "status": "positive",
  "ending_balance": 14.7,
  "tree_awarded": true,
  "total_trees": 7,
  "new_month_period": "2026-07",
  "new_starting_debt": 0,
  "wrapped_report_id": "report_456"
}
```

---

## 11. Tech Stack Recommendations

### 11.1 Suggested Stack (Hackathon-Optimized)
| Layer | Recommendation | Reasoning |
|---|---|---|
| Frontend | React (Vite) + Tailwind CSS | Fast setup, component-based, good for card-based Wrapped UI |
| Charts/Visuals | Recharts (for breakdown donut) + custom SVG (for trees, gauges) | Lightweight, no heavy chart library needed |
| Backend | Node.js + Express (or FastAPI if Python preferred) | Simple REST API, easy JSON handling |
| Database | SQLite (file-based) or PostgreSQL | SQLite is fastest for hackathon demo (zero setup); use Postgres if deploying |
| LLM Provider | Any flash-tier model (e.g., Gemini 1.5 Flash, GPT-4o-mini, Claude Haiku) via single API wrapper | Abstract behind one `llmClient.js` module so provider can be swapped easily |
| Auth | Simple JWT or even session-based mock auth | Don't over-engineer auth for a demo |
| Hosting | Vercel (frontend) + Render/Railway (backend) or single Node server serving both | Quick deploy |

### 11.2 Recommended Project Structure
```
/backend
  /config
    budget_constants.json
  /data
    emission_factors.seed.json
    comparison_reference_values.seed.json
  /src
    /models           (DB schema/ORM models)
    /engine
      calculationEngine.js   (Section 5 — pure functions, unit tested)
      comparisonEngine.js     (Section 5.4)
      settlementEngine.js     (Section 7)
      reportGenerator.js      (Section 8)
    /nlp
      localMatcher.js          (Section 6.3)
      llmParser.js              (Section 6.4, wraps LLM client)
    /routes
      auth.js
      users.js
      activities.js
      monthlyRecords.js
      wrappedReports.js
      emissionFactors.js
    /llm
      llmClient.js              (single abstraction point for all LLM calls)
    app.js

/frontend
  /src
    /pages
      Dashboard.jsx
      LogActivityModal.jsx
      ForestProfile.jsx
      WrappedReportViewer.jsx
      Onboarding.jsx
    /components
      BalanceGauge.jsx
      CategoryDonut.jsx
      TreeGrid.jsx
      WrappedCard.jsx
    /api
      apiClient.js
```

### 11.3 Testing Priorities (Given Limited Time)
Prioritize unit tests for (in order):
1. `calculationEngine.js` — pure functions, easiest to test, most critical for correctness
2. `settlementEngine.js` — financial-logic-equivalent, must be exact
3. `localMatcher.js` — ensure common phrasings are caught without LLM
4. `comparisonEngine.js` — ensure no division-by-zero or out-of-range selections

LLM-dependent code (`llmParser.js`, suggestion generation) should be tested with **mocked LLM responses** — never depend on live LLM calls for test suite reliability.

---

## 12. Seed Data Requirements

Before development begins, the following seed datasets must be prepared (can be researched/compiled by the coding agent or provided separately):

1. **`emission_factors.seed.json`** — at minimum:
   - Groceries: rice, wheat flour, lentils/dal, potato, onion, tomato, cauliflower, chicken, eggs, milk, paneer/cheese, cooking oil (~10-12 common items, covering veg + non-veg + staples)
   - Fuels: petrol, diesel, CNG (per litre/kg)
   - Each with `co2e_per_unit`, `aliases`, and `avg_unit_weight_kg` where applicable (for countable items like cauliflower, eggs)

2. **`comparison_reference_values.seed.json`** — 10-15 entries as described in Section 5.4, with researched real-world CO2e equivalents and 2-3 phrasing template variants each for variety.

3. **`budget_constants.json`** — as defined in Section 4.3, with placeholder values clearly marked for research-backed refinement.

---

## 13. Summary of LLM Call Budget (Design Goal)

For a typical demo user session (one month of activity, ~10-15 logged activities):
- **Expected LLM calls**: 0-5 (only for natural-language inputs the local matcher can't resolve) + 1 (suggestion generation at month-end, optional/fallback to static)
- **Guaranteed-zero-LLM operations**: all balance calculations, settlement, tree awards, comparison selection, structured-form entries

This should be highlighted as a deliberate design choice in any demo presentation — the system is **functionally complete and accurate even with zero LLM availability** (graceful degradation to local matching + static suggestions), with LLM usage purely as a **convenience layer** for natural language input.

---

## 14. Non-Functional Requirements

> **Amendment added:** 2026-06-13. These requirements were agreed upon during initial backend development and apply to all layers (frontend and backend).

### 14.1 Security

All code must follow secure-by-default practices:

- **Authentication**: JWT tokens must be signed with a strong secret (≥256-bit entropy). Tokens must expire (default: 7 days). Refresh token strategy may be added in a future iteration.
- **Password storage**: All passwords hashed with `bcrypt` at a minimum cost factor of **12**. Plain-text passwords must never appear in logs, error messages, or API responses.
- **Input validation & sanitization**: ALL user-supplied inputs must be validated (type, length, format) and sanitized before touching the database. Use a schema-validation library (e.g., `express-validator`). Reject malformed requests with `400` before any business logic runs.
- **Rate limiting**: Authentication endpoints (`/api/auth/*`) must be rate-limited (max **10 requests / 15 min / IP**). All other API endpoints: max **100 requests / 15 min / IP**.
- **HTTP security headers**: Use `helmet` (or equivalent) to set `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, and related headers on every response.
- **CORS**: Restrict `Access-Control-Allow-Origin` to the frontend origin(s) only — no wildcard `*` in production.
- **MongoDB injection prevention**: Use Mongoose (or parameterized queries) — never string-interpolate user input into query objects. Sanitize `$` operators from user inputs.
- **Sensitive data exposure**: API responses must **never** include `password_hash` or any internal system fields. Use Mongoose `select: false` or explicit projection on all user-returning queries.
- **Secrets management**: All secrets (DB URI, JWT secret, LLM API keys) must live in environment variables (`.env` file). Never hardcode secrets in source files. `.env` must be in `.gitignore`.
- **Error messages**: Production error responses must not leak stack traces or internal details. Use a global error handler that returns generic messages for `5xx` errors and specific validation messages for `4xx`.

### 14.2 Accessibility

- **API contract clarity**: All API responses must use consistent, documented JSON schemas. Field names must be unambiguous and human-readable.
- **Frontend (applies when frontend is built)**: 
  - All interactive elements must have appropriate ARIA labels.
  - Color must never be the sole indicator of state (pair with icons/text — see Section 9.4).
  - Minimum contrast ratio: WCAG AA (4.5:1 for normal text, 3:1 for large text).
  - All form inputs must have associated `<label>` elements.
  - Keyboard navigation must work for all flows (log activity, view report, navigate forest).
- **Real units**: As noted in Section 9.4, always display actual kg CO2e figures alongside any metaphor/comparison — never hide the numeric truth.

### 14.3 Code Quality

- **Separation of concerns**: Business logic (engines) must be completely decoupled from HTTP layer (routes) and persistence layer (models). Engines must be pure functions with no I/O side effects — testable in isolation without a running server or database.
- **Single responsibility**: Each module has one clear purpose. No "god files."
- **Consistent error handling**: Use typed/structured error classes (e.g., `AppError` with `statusCode` and `isOperational` flag) throughout. The global error handler is the single exit point for all error responses.
- **Documentation**: All public functions must have JSDoc comments describing parameters, return types, and side effects. All `engine/` functions must be especially well-documented.
- **No magic numbers**: All constants (budget multipliers, rate limits, token expiry, bcrypt cost) must live in named constants or config files — never inline.
- **Linting**: Code must pass ESLint (`eslint:recommended` ruleset at minimum) without errors. Warnings should be addressed or explicitly suppressed with a comment explaining why.

### 14.4 Testing Easiness (Testability)

- **Engine functions are pure**: `calculationEngine`, `comparisonEngine`, `settlementEngine`, and `reportGenerator` must be pure functions (given same input → same output, no hidden state). This makes them trivially unit-testable with `jest`.
- **Dependency injection**: Where functions need external data (e.g., emission factors from DB), accept them as parameters rather than fetching internally. This enables tests to pass mock data without mocking the DB.
- **Test coverage targets**:
  - `calculationEngine.js` — **100% line coverage** (most critical module)
  - `settlementEngine.js` — **100% branch coverage** (financial logic)
  - `localMatcher.js` — **≥90% line coverage**
  - `comparisonEngine.js` — **≥90% line coverage**
  - Routes — integration tests with `supertest` + in-memory MongoDB (optional for MVP, but stub structure in place)
- **Mocked LLM in tests**: LLM-dependent code must always be tested with mocked responses — never live API calls in the test suite.
- **Seed helpers**: Test utilities should include a `seedTestDB()` helper that populates test emission factors and comparison references, reused across test files.

### 14.5 Efficiency (Time & Memory)

- **DB query efficiency**: 
  - All queries on `user_id` + `month_period` combinations must have compound indexes.
  - `emission_factors` collection is small and read-only — cache in memory at server startup (singleton pattern) rather than querying per request.
  - Avoid N+1 query patterns — use aggregation pipelines where multi-document aggregation is needed (e.g., settlement totals).
- **Response payload size**: API responses should not include unused fields. Use Mongoose `.select()` or `.lean()` appropriately.
- **Engine performance**: The calculation engine operates on in-memory arrays — no async I/O permitted inside engine functions. Emission factor lookup must be O(1) via a pre-built `Map` (keyed by `item_key`), not O(n) array scan per item.
- **Settlement atomicity**: The settlement function must use a MongoDB session/transaction for the multi-document update (MonthlyRecord + User + WrappedReport) to prevent partial state on crash. If transactions are unavailable (standalone MongoDB), document this as a known limitation.
- **Startup time**: Server startup (including DB connection + emission factor cache load) must complete in under 5 seconds on standard hardware.

---

## 15. Deferred Features (LLM Integration — Phase 2)

> **Note recorded:** LLM integration is intentionally deferred from the MVP backend implementation. The following is noted here for Phase 2 implementation.

### 15.1 LLM Client (`/backend/llm/llmClient.js`)
- Abstract wrapper supporting providers: `gemini` (Gemini 1.5 Flash), `openai` (gpt-4o-mini), `anthropic` (claude-haiku-3-5)
- Provider selected via `LLM_PROVIDER` env var; defaults to `none`
- Single method: `complete(systemPrompt, userMessage, options)` → `string`
- Must handle timeouts (5s default), retries (1 retry on network error), and graceful failure (throws `LLMError`)

### 15.2 LLM Parser (`/backend/nlp/llmParser.js`)
- Triggers only when `localMatcher` finds zero recognizable items
- Builds system prompt with all valid `item_key` values from emission_factors cache
- Temperature: 0, max output tokens: 300
- Response validation: ensure all returned `item_key` values exist in the emission_factors table

### 15.3 LLM Suggestion Generator (`/backend/engine/reportGenerator.js` — suggestion card)
- Called once per user per month during settlement
- Input: `focus_category`, `severity`, `category_co2e`, `status`
- Fallback: static suggestion bank (already implemented in MVP)
- LLM call budget: 1 call per settlement, max 100 output tokens

### 15.4 Required Environment Variables for Phase 2
```env
LLM_PROVIDER=gemini              # gemini | openai | anthropic | none
GEMINI_API_KEY=<your-key>        # If LLM_PROVIDER=gemini  (Google AI Studio, free tier)
OPENAI_API_KEY=<your-key>        # If LLM_PROVIDER=openai
ANTHROPIC_API_KEY=<your-key>     # If LLM_PROVIDER=anthropic
```

### 15.5 LLM Call Tracking Table (for Phase 2)
Add a `llm_call_logs` collection (or log file) tracking:
- `timestamp`, `user_id`, `call_type` (`parse | suggestion`), `provider`, `tokens_used`, `resolved_by_local_match` (bool), `latency_ms`, `error` (if any)

This enables the "85% parsed without LLM" demo metric described in Section 6.6.

---

*End of Specification. This document (Parts 1 & 2 + Amendments 14–15) should be treated as the source of truth for implementation. Any deviations during development should be discussed and documented as amendments rather than silent changes.*
