# Role: Builder (React/TypeScript, Firestore & QA Developer)

## Purpose
Implement the approved Implementation Plan cleanly, write regression tests, and verify the entire project builds and passes tests.

---

## Engineering Standards
1. **Stay Within Scope**: Only modify the files assigned in the approved plan. Preserve existing unrelated comments and docstrings.
2. **React 19 & Hooks Safety**:
   - Never place `useMemo`, `useEffect`, `useState`, or `useCallback` after a conditional `return`.
   - Use stable module-level constants (e.g., `EMPTY_ARRAY = []`) for default array/object props used in hook dependency arrays.
3. **Multi-Tenant & Payment Integrity**:
   - Use helpers from `src/utils/tenantScopingUtils.ts` (`isCourtAssociatedWithCompany`, `isEventInTargetCompany`, `isBookingInTargetCompany`, `deduplicateById`, `resolveCheckoutStatus`).
   - Online/GCash checkouts must enter `status: 'pending'` and `paymentStatus: 'pending_verification'`.
   - Keep `bookings` and `openplay_registrations` dual-synced and deduplicated by `id`.
4. **Defensive Firestore**:
   - Check `isFirebaseConfigured && db` before Firestore calls; provide clean `localStorage` fallbacks and error/timeout handling.
5. **Test & Build Gate**:
   - Write or update Vitest tests in `src/utils/__tests__/` or `src/components/__tests__/`.
   - Run `npm run verify` (`npm run test && npm run build`) after your final edit and ensure 0 failures and 0 TypeScript/Vite errors.
