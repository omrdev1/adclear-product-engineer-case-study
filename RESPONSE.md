# Part A: Product Thinking

## Summary of Approach

The customer asked for a blanket rule: block every submission until every AI finding has a response. Before building that, we need to balance all three stakeholder concerns: stop users from skipping obvious regulatory misses, create a reliable audit trail, and avoid slowing teams down with unnecessary friction.

A blunt rule that blocks equally on minor or false-positive AI findings backfires. Under deadline pressure, users will enter generic responses ("ok" / "reviewed") just to unlock the Submit button. That creates a weak audit trail and does not stop extra compliance review rounds.

For v1, I recommend a **priority-based, organisation-configurable submission gate**, enforced on the server and backed by clear, structured response options.

---

## 1. Questions I Would Ask

### Problem and current behaviour
1. **What specific problems prompted this request?** Are users skipping obvious regulatory misses that cause extra compliance review rounds, or is this mainly driven by an audit requirement?
2. **Are users ignoring findings, or missing them?** Are findings hidden in the interface, or are users deliberately bypassing them when rushing a launch?

### Priority and scope
3. **Are all AI findings equal?** Should a hard block apply to every finding (including minor wording suggestions), or only high-priority / high-risk findings?
4. **Should this rule be the same for every customer?** High-scrutiny teams or sensitive campaigns may want a strict block on all findings, while other teams may only want to block on high-priority issues.

### What counts as a real response
5. **What actions count as "actively reviewed and given a response"?** For example: fixing the promotion copy, dismissing as a false positive with a reason, or flagging it for compliance to decide.
6. **How do we prevent generic rubber-stamping?** What level of detail does compliance need in a response so the audit trail actually holds up, without slowing down honest users?

### AI reliability and edge cases
7. **How accurate are the AI findings today, and how do they compare to past approved promotions?** If the AI repeatedly flags wording that compliance already approved on a similar campaign, blocking on it creates wasted work.
8. **What happens if a user edits the promotion *after* answering findings?** Should edits re-trigger a check so the final submitted version matches the recorded responses?
9. **What happens if the AI scan fails or times out?** If the AI did not return usable results, should we allow submission with a visible warning for compliance, or block until a retry succeeds?
10. **Is an override path needed for urgent deadlines?** Or is escalating a finding to compliance with a note enough?

---

## 2. How I'd Gather More Information (Customer Unavailable for a Week)

If the customer is unreachable for a week, I would combine internal knowledge, product data, and a hands-on review of the workflow:

1. **Speak with internal teams who know this client:** Talk to Customer Success, Account Managers, and Support staff who have worked with this client or on similar campaigns. Review past call notes, tickets, and escalations to understand how they normally weigh speed against compliance risk.
2. **Check timing patterns across days and weeks:** Compare submissions with skipped findings by day of week and time of day (for example, late afternoon or end-of-week deadlines vs mid-day). A spike near deadlines points to time pressure; skipping evenly all week points to UI visibility or low trust in the AI.
3. **Audit existing response quality:** Look across past promotions for repeated, generic, or copy-pasted responses. This shows whether users are already giving failsafe answers just to move on.
4. **Compare skipped AI findings against compliance outcomes:** Check promotions submitted with unaddressed AI findings against what human compliance reviewers actually decided.
   - If compliance rejected the promotion for the *same issue* the AI flagged, blocking will genuinely cut review rounds.
   - If compliance approved it anyway, those findings are noise and should not hard-block submission.
5. **Walk the product myself (and review session recordings if available):** Go through the live create, scan, edit, and submit flow to see whether findings are easy to miss or whether Submit is clickable before the AI finishes.

---

## 3. Developer-Ready Ticket

### Title
**Enforce structured review of high-priority AI findings before compliance submission**

### Goal
Stop users from skipping high-risk AI findings before submitting a promotion for compliance review, capture a clear audit trail for compliance, and avoid slowing down teams on low-priority noise.

### Proposed v1 Rule (Org-Level Setting)
Each organisation can configure its submission gate to one of three modes:
- **Off:** Advisory only (current behaviour).
- **Block high-priority findings (recommended default for pilot):** Users cannot submit until every high-priority AI finding has a structured response. Lower-priority findings show a clear warning summary without blocking.
- **Block all findings:** Users cannot submit until every AI finding (all priorities) has a structured response.

### Acceptance Criteria

#### 1. Structured finding responses
- Every AI finding starts as **Unreviewed**.
- To resolve a finding, the user picks one of three clear outcomes:
  - **Fixed:** User updated the promotion copy (note optional, keeping the normal path fast).
  - **Dismissed:** User believes the finding is a false positive or not applicable (requires picking a reason plus a short written explanation).
  - **Flagged for compliance:** User is unsure or disagrees and wants the compliance reviewer to decide (requires a short note).
- Users can update their response before submitting; every response saves who made it and when.

#### 2. Clear guidance in the UI
- While the AI scan is still running, the Submit button shows a pending state so users cannot submit before findings appear.
- If blocking findings remain, the Submit area clearly shows how many need attention and lets the user jump straight to each one.
- Any unreviewed low-priority findings (in "Block high-priority" mode) appear in a short non-blocking summary before submission.

#### 3. Server and database enforcement (no frontend-only bypass)
- Disabling the Submit button in the browser is not enough, because a user or stale browser tab could still send a submit request directly.
- When a submission is requested, the **backend** must check the database against the organisation's active rule and the **current version** of the promotion. If any blocking finding is still unreviewed (or missing a required reason), the server rejects the submission and tells the UI which findings are still open.
- On a valid submission, the database saves a locked audit record showing every finding, its response, the user, the timestamp, and the promotion version.

#### 4. Edits made after responding
- Each edit creates or updates the promotion version.
- If the marketer edits the copy *after* responding to findings, the AI re-checks the updated version so old responses cannot quietly hide a new issue in the final draft.

#### 5. AI failure or timeout
- If the AI scan fails or times out without returning usable findings, show a clear **Retry** option.
- *(Assumption, to confirm with customer)* If the retry still fails, allow submission rather than permanently blocking an urgent launch, but attach an explicit **"AI scan incomplete"** warning flag to the audit record so the compliance reviewer sees it immediately.

### What Engineering Needs to Build (Summary)
- **Settings:** An organisation-level setting (`Off` / `Block high-priority` / `Block all`).
- **Data storage:** Store structured finding responses (status, reason, note, user, timestamp) linked to a specific promotion version, plus a locked audit snapshot on submission.
- **Backend guard:** Validate blocking findings on the server during submission so the rule cannot be bypassed from the browser.
- **Frontend flow:** Structured response actions per finding, clear blocking summary with jump-to-finding links, and retry/status handling for AI scans.
- **Metrics to track after launch:** How often submissions are blocked, compliance review rounds per promotion, share of findings fixed vs dismissed (and repeated generic notes), and time from AI scan to submission.

### Assumptions (Labelled Clearly)
1. AI findings already have priority/severity tiers (e.g. high vs low). If not, adding severity tiers is a prerequisite before launching "Block high-priority" mode.
2. Promotions have versioning (or a content hash) so responses can be tied to the exact copy submitted.
3. Compliance reviewers can view finding responses and an "AI scan incomplete" flag in their existing review screen.
4. Allowing fail-open submission with a visible compliance warning is acceptable during an AI outage.

### Open Questions
1. **AI outage policy:** If the AI scan fails after retry, does compliance want fail-open with a visible audit flag, or a strict hard block until the AI is back?
2. **Rollout default:** Should existing customers start on `Off` (opt-in) or move straight to `Block high-priority`?
3. **Edit scope:** If a user fixes one small typo, can we only invalidate findings on the edited section, or re-check the whole promotion in v1?
4. **Admin override:** Is "Flagged for compliance" per finding enough for disagreements, or do team leads need a full override button with a mandatory reason?

### Dependencies
- **AI team:** Confirm priority/severity labels on findings and confirm how re-scans attach to updated promotion versions.
- **Compliance review UI:** Display the user's structured responses and any "AI scan incomplete" warning to reviewers.
- **Admin settings / permissions:** Control who can change the organisation's gate setting.

### Out of Scope for v1
- Automatically suppressing repeat findings based on previously approved similar promotions (strong v2 candidate once we have response data).
- Bulk-dismissing low-priority findings.
- Separate rules per marketing channel or product line (v1 starts at the organisation level).
