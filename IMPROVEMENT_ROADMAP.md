# Dukaan Pay v2 — Engineering Roadmap & QDay Ecosystem Improvements

> **Status:** To Be Confirmed
>
> **Technical Reference:** Grounded directly in `ShopBillPay.sol`, `MerchantRegistry.sol`, `verify/verify.mjs`, `ShopBillPay.t.sol`, and `README.md`.

---

## 1. v1 Baseline & Identified Enhancement Opportunities

| Area | v1 Behavior | Code Reference & v2 Opportunity |
| :--- | :---: | :--- |
| **Live $2 `tUSD8` settlement on Aevum** | **Live on Aevum** | Block `#4184566`, `0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17` (`ShopBillPay` `0xB0da...26A5`). |
| **Merchant registry onboarding** | **Baseline** | `MerchantRegistry.sol:38` (`registerMerchant`) is permissionless for fast onboarding; `registerMerchantByAdmin` exists at line 60, and adding a separate `isVerified` flag will distinguish self-registered shops from curated/vetted merchants. |
| **CLI proof contract & transfer checks** | **Baseline** | `verify.mjs:79-81` matches `BILL_PAID_TOPIC` broadly and `verify.mjs:114-117` prints a receipt summary even when `matchingTransfer` is unmatched; v2 will allowlist `ShopBillPay` and require an exact `tUSD8` `Transfer` match. |
| **`billId` uniqueness enforcement** | **Baseline** | `ShopBillPay.sol:145-166` enforces `isNonceUsed` and `isIntentSettled`; adding `billPaidAt[bill.billId] != 0` will make historical `billPayer` and `billPaidAt` records immutable across nonces. |
| **Automated test suite** | **Baseline** | `ShopBillPay.t.sol:82-178` covers 6 core unit tests using a 6-decimal mock ERC-20; v2 expands into fuzz, invariant, Aevum fork, and Playwright E2E coverage. |
| **Demo accessibility** | **Baseline** | `README.md:133` documents local setup (`http://localhost:5173`) and the YouTube walkthrough; v2 adds a hosted zero-install demo URL. |
| **Customer checkout flow** | **Baseline** | Customer currently signs 2 transactions (`approve` + `pay`); `tUSD8` supports EIP-2612 `permit` (`version = "2"`), enabling 1-signature `payWithPermit` in v2. |

---

## 2. Prioritized v2 Roadmap

### P0 — Foundation Hardening
1. **Harden `verify/verify.mjs`:**
   - Pin/allowlist the deployed `ShopBillPay` address (`0xb0da9c9a611e16ff10904c649ba6771277ca26a5`, overridable via `--contract`), when matching `billLog.address`.
   - Exit with code `1` (`INVALID / UNPROVEN`) if `matchingTransfer` on `tUSD8` (`0x4565...3483`) is missing or does not match `(payer, merchant, amount)`.
2. **Enforce `billId` Uniqueness in `ShopBillPay.sol`:**
   - Add `if (billPaidAt[bill.billId] != 0) revert BillIdAlreadyUsed(bill.billId);` before state updates (line 162) so historical `billPayer` / `billPaidAt` records remain immutable.
3. **Distinguish "Registered" vs. "Verified" in `MerchantRegistry.sol` & UI:**
   - Add `bool isVerified` set only by `registerMerchantByAdmin` / `verifyMerchant` (resetting on self-edits), and display distinct **Registered Shop** vs. **Verified Shop** badges in the UI.

### P1 — UX & Accessibility Improvements
4. **Deploy a Hosted, Zero-Install Demo URL:**
   - Host `web/` on Vercel/Cloudflare Pages and link it at the top of `README.md` with two clear modes: **Interactive Tour (Demo Mode)** and **Live Aevum Testnet Mode** (plus starter `tUSD8` / `tQDAY` setup instructions).
5. **1-Signature Customer Checkout (`EIP-2612 permit`):**
   - Add `payWithPermit(Bill, merchantSig, deadline, v, r, s)` in `ShopBillPay.sol` (matching `tUSD8`'s `permit`) to collapse 2 transactions (`approve` + `pay`) into 1—with optional rate-limited relayer support so customers need `0 tQDAY`.

### P2 — Test Coverage & Ecosystem Expansion
6. **Expand Foundry & E2E Test Coverage:**
   - Add tests for `billId` collision rejection, `FeeOnTransferToken` rejection, `Expired` / `BadSignature` / `NonceUsed` edge cases, **Fuzz + Invariant tests** (conservation of `tUSD8` balances), a **fork test against live `tUSD8` (`0x4565...3483`) on Aevum RPC**, and Playwright E2E tests.
7. **Sharpen the Counter-POS Wedge:**
   - Focus the live demo on the **in-person QR-at-counter reconciliation flow** (merchant POS + instant `verify.mjs` / static receipt confirmation + daily Z-report CSV export using chunked `<= 1,000`-block `eth_getLogs`).

---

## 3. What NOT to Chase (Avoid Scope Dilution)
- Do **not** bolt on unrelated AI-agent/MCP/ERC-1271 complexity unless tied to a concrete shop POS workflow.
- Do **not** copy Renew (subscriptions), ACH (multilateral netting), or Bountwin (split GitHub escrow).
- Do **not** invent a project token or unverified mainnet scale claims—keep the focus on a rock-solid, honest `tUSD8` shop checkout.
