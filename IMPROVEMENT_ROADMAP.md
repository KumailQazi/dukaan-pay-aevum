# Dukaan Pay — Validated Audit & Prioritized Improvement Roadmap

> **Status:** To Be Confirmed
>
> **Validation Note:** Every technical finding below was cross-checked against `ShopBillPay.sol`, `MerchantRegistry.sol`, `verify/verify.mjs`, `ShopBillPay.t.sol`, and `README.md`.

---

## 1. Validation Verdict on the Review

| Claim | Status | Verified Code Evidence |
| :--- | :---: | :--- |
| **Live $2 `tUSD8` tx is real on Aevum** | **Confirmed** | Block `#4184566`, `0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17` (`ShopBillPay` `0xB0da...26A5`). |
| **Merchant registry is self-asserted** | **Confirmed** | `MerchantRegistry.sol:38` (`registerMerchant`) is permissionless; any EOA can self-assert any name/location. (`registerMerchantByAdmin` exists at line 60, but `isRegistered` does not distinguish self-registered vs. vetted.) |
| **`verify.mjs` doesn't allowlist contract or require transfer match** | **Confirmed** | `verify.mjs:79-81` matches `BILL_PAID_TOPIC` from *any* contract address; `verify.mjs:114-117` prints `VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN` even when `matchingTransfer` is `undefined`. |
| **`ShopBillPay.sol` does not enforce unique `billId`** | **Confirmed** | `ShopBillPay.sol:145-166` checks `isNonceUsed` and `isIntentSettled`, but never reverts if `billPaidAt[bill.billId] != 0`—allowing a new signed bill with a reused `billId` to overwrite `billPayer` and `billPaidAt`. |
| **Test suite has 6 Foundry tests with mock token** | **Confirmed** | `ShopBillPay.t.sol:82-178` has 6 `test_*` functions using a mock ERC-20 (`decimals() = 6`), with no fuzz, invariant, fork, or E2E tests. |
| **No hosted app URL in README** | **Confirmed** | `README.md:133` documents `http://localhost:5173` + YouTube video, without a hosted Vercel/Cloudflare demo URL. |
| **Customer needs `tQDAY` + 2 txs (`approve` + `pay`)** | **Confirmed** | No `permit()` / `transferWithAuthorization()` path in `ShopBillPay.sol` yet. |

---

## 2. Prioritized Improvement List

### P0 — Fix Trust & Proof Integrity First (Highest Rubric Impact: Safety 15 + Technical 15)
1. **Harden `verify/verify.mjs`:**
   - Pin/allowlist the deployed `ShopBillPay` address (`0xb0da9c9a611e16ff10904c649ba6771277ca26a5`, overridable via CLI flag) when matching `billLog.address`.
   - **Fail** (exit code `1` + `INVALID / UNPROVEN`) if `matchingTransfer` on `tUSD8` (`0x4565...3483`) is missing or does not match `(payer, merchant, amount)`.
2. **Enforce `billId` Uniqueness in `ShopBillPay.sol`:**
   - Add `if (billPaidAt[bill.billId] != 0) revert BillIdAlreadyUsed(bill.billId);` before state updates (line 162) so historical `billPayer` / `billPaidAt` records are immutable.
3. **Make "Registered" vs. "Verified" Honest in `MerchantRegistry.sol` & UI:**
   - Either rename UI badges to **"Registered Shop"** for self-registered merchants, or add a `bool isVerified` flag set only by `registerMerchantByAdmin` / curator so the badge matches the trust guarantee.

### P1 — Remove Judge & Customer Friction (UX 15 + Demo 10 + Utility 15)
4. **Deploy a Hosted, Zero-Install Demo URL:**
   - Host `web/` on Vercel/Cloudflare Pages and link it at the top of `README.md` with two clear modes: **Interactive Tour (Demo Mode)** and **Live Aevum Testnet Mode** (plus a small starter `tUSD8` faucet/instructions).
5. **1-Signature Customer Checkout (`EIP-2612 permit` / `EIP-3009`):**
   - Add `payWithPermit(Bill, merchantSig, deadline, v, r, s)` in `ShopBillPay.sol` (matching `tUSD8`'s `permit`) to collapse 2 transactions (`approve` + `pay`) into 1—and optionally add a rate-limited relayer so customers need `0 tQDAY`.

### P2 — Upgrade Test Rigor & Sharpen the Wedge (Innovation 20 + Technical 15)
6. **Expand Foundry & E2E Test Coverage:**
   - Add tests for: `billId` collision rejection, `FeeOnTransferToken` rejection, `Expired` / `BadSignature` / `NonceUsed` edge cases, **Fuzz + Invariant tests** (conservation of `tUSD8` balances), a **fork test against real `tUSD8` (`0x4565...3483`) on Aevum RPC**, and Playwright E2E tests.
7. **Sharpen the Counter-POS Wedge:**
   - Focus the live demo on the **in-person QR-at-counter reconciliation flow** (merchant POS + instant `verify.mjs` / static receipt confirmation + daily Z-report CSV export using chunked 1,000-block `eth_getLogs`).

---

## 3. What NOT to Chase (Avoid Scope Dilution)
- Do **not** bolt on unrelated AI-agent/MCP/ERC-1271 complexity unless tied to a concrete shop POS workflow.
- Do **not** copy Renew (subscriptions), ACH (multilateral netting), or Bountwin (split GitHub escrow).
- Do **not** invent a project token or unverified mainnet scale claims—keep the focus on a rock-solid, honest `tUSD8` shop checkout.
