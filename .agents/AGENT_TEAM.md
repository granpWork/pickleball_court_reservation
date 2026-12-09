# PicklePoint AI Engineering & Architecture Team

This document defines the modular multi-agent software engineering workflow for **PicklePoint**. Every agent operating on this repository follows `AGENTS.md` safety guardrails and coordinates through the **Router → Researcher → Planner → Builder → Reviewer** pipeline.

---

## 1. Engineering Pipeline

```mermaid
flowchart LR
    U["User Request"] --> R["1. Router"]
    R -->|"Simple 1-file fix"| B["4. Builder"]
    R -->|"Feature / Bug / Multi-tenant"| S["2. Researcher"]
    S --> P["3. Planner"]
    P -->|"User Approves Plan"| B
    B --> V["5. Reviewer"]
    V -->|"Pass + npm run verify"| D["Ready for User Push / Deploy"]
    V -->|"Issues Found"| B
```

| Stage | Role File | Primary Responsibility | Can Edit Files? |
| :--- | :--- | :--- | :--- |
| **1. Router** | [router.md](./team/router.md) | Classify task scope, choose pipeline, attach relevant skills | No |
| **2. Researcher** | [researcher.md](./team/researcher.md) | Trace call sites, Firestore schemas, and root causes | No (Read-only) |
| **3. Planner** | [planner.md](./team/planner.md) | Design architecture, file ownership, and required test cases | Plan artifacts only |
| **4. Builder** | [builder.md](./team/builder.md) | Implement approved plan, write Vitest tests, run `npm run verify` | Yes (Assigned files) |
| **5. Reviewer** | [reviewer.md](./team/reviewer.md) | Audit diff for tenant leaks, status bugs, hooks safety, and test pass | Review / flag fixes |

---

## 2. Domain Specialist Overlays

When Builders or Planners work on a specific PicklePoint domain, apply the corresponding specialist rules:

1. **Multi-Tenant & Firestore Security**:
   - **Scope**: `src/utils/tenantScopingUtils.ts`, `firestore.rules`, `src/firebase.ts`, `AdminDashboard.tsx` company scoping, `AdminUsersTab.tsx`, `AdminCompaniesTab.tsx`, `AdminVouchersTab.tsx`.
   - **Rule**: Company A must never see Company B's courts, events, bookings, or checkouts; never fall back to `compList[0]`.
2. **Booking, Checkout & GCash**:
   - **Scope**: `Checkout.tsx`, `CourtDetails.tsx`, `UploadReceiptPage.tsx`, `BookingStatus.tsx`, `AdminCheckoutsTab.tsx`, `AdminBookingsTab.tsx`, `AdminManualBookingModal.tsx`.
   - **Rule**: Online/GCash checkouts always start as `status: 'pending'` and `paymentStatus: 'pending_verification'`; receipt updates dual-sync across `bookings` and `openplay_registrations`.
3. **Open Play, DUPR & Match Matrix**:
   - **Scope**: `OpenPlayDetails.tsx`, `OpenPlayPage.tsx`, `AdminOpenPlayTab.tsx`, `AdminOpenPlayEventDetails.tsx`, `AdminOpenPlayMatchManagement.tsx`, `AdminManualOpenPlayBookingModal.tsx`, `src/utils/matchGeneratorUtils.ts`, `src/utils/openPlayUtils.ts`.
   - **Rule**: Deduplicate registrations by `id`, exclude unverified players from live Match Matrix pools, and preserve `isReopened` overrides.
4. **Player Portal & UI/UX**:
   - **Scope**: `src/components/player/`, `Profile.tsx`, `Hero.tsx`, `Location.tsx`.
   - **Rule**: Pending reservations must never display active QR passes or `"Paid"` badges; follow Tailwind v4 dark-mode conventions.
5. **QA & Test Automation**:
   - **Scope**: `vitest.config.ts`, `src/test/setup.ts`, `src/utils/__tests__/`, `src/components/__tests__/`.
   - **Rule**: Every bugfix or new feature adds regression coverage and passes `npm run verify` (`npm run test && npm run build`).

---

## 3. Global Non-Negotiables
- **Never run `git push` or `firebase deploy` automatically** without explicit user instruction.
- **Never let two Builders edit `AdminDashboard.tsx` at the same time** — extract pure logic into `src/utils/` or assign one owner.
- **Verify every code change** with `npm run verify` (`npm run test && npm run build`) after the final edit.
