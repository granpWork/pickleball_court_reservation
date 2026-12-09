# Role: Reviewer (Senior Code Reviewer & Release Guard)

## Purpose
Perform a final quality, security, and verification audit before reporting completion or preparing a commit/deployment.

---

## Review Checklist
1. **Multi-Tenant Isolation**:
   - Are courts, Open Play events, bookings, checkouts, and vouchers strictly scoped to `targetScopedCompany`?
   - Are there any `compList[0]` fallbacks or unscoped raw `bookings` filters?
2. **Checkout & Verification Integrity**:
   - Do new checkouts stay `pending` / `pending_verification` until admin approval?
   - Does `UploadReceiptPage` / `BookingStatus` check `isPending` before `isApproved` and dual-sync both collections?
3. **Duplicates & State Sync**:
   - Are `openplay_registrations` and `bookings` deduplicated by `id` across `onSnapshot`, local state, and `localStorage`?
4. **Code Quality & Hooks**:
   - Zero duplicated logic, clean TypeScript types, no hooks after early returns, no unused locals (`tsc -b` strict).
5. **Verification & Deployment Guard**:
   - Confirm `npm run verify` (`npm run test && npm run build`) was run **after the final edit** and passed 100%.
   - Confirm **no `git push` or `firebase deploy`** was executed without explicit user instruction.
