# 🏪 Dukaan Pay — Verifiable Shop-Bill Payments on QDay Aevum Testnet

> **A shop signs a bill; a customer pays in stablecoins; anyone can independently prove the receipt on-chain without our servers.**

Built for the **QDay Aevum Builder Challenge #1** (Nov 16 – Dec 11, 2026).

- **Demo Video (v2)**: [Watch on YouTube](https://youtu.be/SO_m4DVrK2k)
- **Try it (local, zero-install tour)**: `cd web && npm install && npm run dev`, then open the banner's **Interactive Tour (Demo Mode)** — no wallet or tokens needed. A public hosted URL is **not yet deployed**; `web/vercel.json` ships ready for Vercel/Cloudflare Pages (SPA rewrite included).
- **Live Payment Proof**: [`0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17`](https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17) (Block `#4184566`, `$2.00 tUSD8`)
- **Tags**: `Payments` · `Stablecoins` · `DeFi` · `EIP-712` · `QDay` · `Aevum`

---

## 🎯 The Core Problem & Our Wedge

In conventional crypto payment checkouts:
1. **The amount is an editable form field in the customer's browser**: Nothing stops a payer from paying $0.01 for a $40 invoice, or a merchant from disputing the agreed amount.
2. **"Paid" is a fragile client-side boolean**: Receipts depend on a centralized backend database that can go offline or be forged.
3. **Merchants face gas friction**: Small shops are forced to maintain volatile gas tokens just to generate an invoice.

### The Four Winning Pillars
1. **The Bill is Signed, Not Typed (Off-Chain EIP-712)**:
   The shop cryptographically signs the bill (`merchant, amount, billId, issuedAt, deadline, nonce, memo`) off-chain. Changing even 1 cent in the payload invalidates the signature and causes the contract to revert with `BadSignature()`. **Zero gas cost for the shop**.
2. **The Receipt is a Three-Way Match**:
   The payment receipt asserts that three facts agree:
   - **Signed Merchant Intent** (EIP-712 digest)
   - **On-Chain Event** (`BillPaid` emitted on Aevum Testnet)
   - **Balance Delta** (Exact 6-decimal `tUSD8` token delta credited to the merchant)
3. **The Proof Page Has No Backend**:
   A static, client-side receipt directly inspects Aevum RPC node. A standalone 120-line Node.js script (`node verify/verify.mjs <txHash>`) lets any judge verify payments independently using only the public RPC.
4. **Strict Idempotency & Expiry**:
   Every bill carries an expiration deadline and sequential per-merchant nonce, preventing replay attacks and double payments on-chain with named custom errors (`BillAlreadyPaid`, `BillExpired`, `NonceUsed`).

---

## 🌐 Network & Token Specification

| Parameter | Value |
| :--- | :--- |
| **Network** | QDay Aevum Testnet |
| **Chain ID** | `44005` (Hex: `0xABE5`) |
| **HTTPS RPC** | `https://rpc-test.qday.info` |
| **Gas Token** | `tQDAY` (18 decimals) |
| **Payment Token (tUSD8)** | `0x456569838f1d43009A91ebA4263147Afd7233483` (**6 decimals**) |
| **Block Explorer** | [https://explorer-test.qday.info/](https://explorer-test.qday.info/) |
| **Compiler Target** | **Shanghai** (`evm_version = "shanghai"`) |

---

## 🏗️ Architecture

```
+-----------------------------------------------------------------------------------+
|                        1. OFF-CHAIN INTENT (ZERO GAS)                             |
|  [Shop POS Terminal]  ---- signs EIP-712 ---->  [QR Code / Deep Link]              |
|  - Merchant address                             - Contains bill struct & sig      |
|  - Exact amount (6 dp)                          - Shop pays ZERO test tokens      |
|  - Unique billId & memo                                                           |
+-----------------------------------------------------------------------------------+
                                          |
                                          v (Customer Scans)
+-----------------------------------------------------------------------------------+
|                       2. ON-CHAIN SETTLEMENT (AEVUM TESTNET)                      |
|  [Customer Wallet]  ---- calls pay() ---->  [ShopBillPay.sol]                     |
|  - Validates payee name on registry         - Recovers signer via ECDSA           |
|  - Checks allowance & balance               - Invariant: balance delta == amount  |
|  - Single confirmation                      - Emits BillPaid event                |
+-----------------------------------------------------------------------------------+
                                          |
                                          v (Event Indexed)
+-----------------------------------------------------------------------------------+
|                     3. INDEPENDENT PROOF (NO BACKEND REQUIRED)                    |
|  [Static Receipt UI]  <=== reads RPC ===>  [Aevum RPC Node: 44005]                |
|  - 3-Way Match Check                       - verify.mjs CLI verification          |
|  - Direct Explorer Link                    - Completely serverless proof          |
+-----------------------------------------------------------------------------------+
```

### Architecture & Security Documentation
- [System Architecture](docs/architecture.md): Three-band data flow and on-chain invariants (`ShopBillPay.sol` + `MerchantRegistry.sol`).
- [Threat Model](docs/threat-model.md): Tampering, replay, fee-on-transfer, and payee-spoofing mitigations.
- [Architecture Decisions](docs/decisions.md): Why EIP-712, 6-decimal integer math, and Shanghai EVM target were chosen.

---

## 📱 The Seven Designed UI States

1. **Bill Loaded & Verified**: Local pre-flight check validates EIP-712 signature against the merchant address before the wallet is ever prompted.
2. **Wrong Network**: Automatically detects `chainId !== 44005` and provides a 1-click `wallet_switchEthereumChain` / `wallet_addEthereumChain` button.
3. **Waiting for Wallet**: Locks input to prevent double-submissions.
4. **Rejected by User**: Calm, reassuring intentional state (*"You cancelled. The bill remains open until expiration."*).
5. **Submitted, Confirming**: Live pending transaction hash with one-click link to the Aevum Explorer.
6. **Confirmed Receipt**: Displays the 3-way match reconciliation table and receipt verification command.
7. **Reverted with Named Reason**: Decodes custom errors (`BillAlreadyPaid`, `BillExpired`, `BadSignature`) with links to prior payments.

---

## ⚡ Quickstart Guide (Run Locally in 5 Minutes)

### 1. Smart Contracts (Foundry)
```bash
cd contracts
forge test -vvv                                   # unit + fuzz + invariant (fork test auto-skips offline)
RUN_FORK_TESTS=true forge test --match-path test/ShopBillPayFork.t.sol -vvv   # live Aevum fork test
```
The suite covers:
- `test_HappyPathPayment`: exact 6-decimal token deltas, zero contract custody.
- `test_RevertWhen_AmountTampered`, `test_RevertWhen_DoublePaymentAttempted`, `test_RevertWhen_BillExpired`, `test_RevertWhen_MerchantUnregistered`, `test_RevertWhen_ZeroAmount`.
- `test_RevertWhen_BillIdReusedWithNewNonce`: same `billId` under a new nonce reverts `BillIdAlreadyUsed`; historical `billPayer`/`billPaidAt` stay immutable.
- `test_RevertWhen_FeeOnTransferToken`: fee-on-transfer tokens revert `FeeOnTransferToken`.
- `test_PayWithPermit_HappyPath`, `test_PayWithPermit_SucceedsAfterPermitFrontRun`, `test_RevertWhen_PermitInvalidOrExpired`: 1-signature EIP-2612 checkout and front-run tolerance.
- `test_MerchantRegistry_VerifiedVsRegisteredAndResetOnRename`: `isVerified` separation and reset-on-self-edit.
- `testFuzz_PayValidAmounts`: fuzzed amounts/nonces with exact deltas and immutable records.
- `invariant_ZeroCustodyAndBalanceConservation`: 128k invariant calls assert contract balance stays 0 and token supply is conserved across `pay` and `payWithPermit`.
- `testFork_AevumLiveTUSD8PayWithPermit`: runs against live `tUSD8` (`0x4565…3483`) on the Aevum RPC and settles a real `$2.00` permit payment on a fork.

### 2. Frontend Setup & Configuration (Vite + React + Viem)
Copy `.env.example` into `web/.env` and configure the live Aevum Testnet addresses:
```bash
cp .env.example web/.env
```
Set the following in `web/.env`:
```env
VITE_CHAIN_ID=44005
VITE_RPC_URL=https://rpc-test.qday.info
VITE_BLOCK_EXPLORER=https://explorer-test.qday.info/
VITE_TUSD8_ADDRESS=0x456569838f1d43009A91ebA4263147Afd7233483
VITE_MERCHANT_REGISTRY_ADDRESS=0xB3Ac490b043c468706CE67029C1d63640D085BCa
VITE_SHOP_BILL_PAY_ADDRESS=0xB0da9c9A611E16FF10904C649bA6771277ca26A5
VITE_LOCAL_MODE=false
```
Then install dependencies and start the frontend:
```bash
cd web
npm install
npm run dev
```
Open `http://localhost:5173`:
1. **Shop POS tab** (Merchant wallet `0x5bb58eb309A3cC7e0e8c15B14d71466b28E22bA0`): Sign an EIP-712 bill (**0 gas**), then click **Open Customer Pay Screen**.
2. **Customer Pay tab** (Customer wallet with `tUSD8` + `tQDAY` gas): Approve `tUSD8` and settle the bill on-chain.
3. *(Optional)* To redeploy contracts yourself, export a funded testnet key and run `bash real-testing/deploy-aevum.sh` (see [real-testing/README.md](real-testing/README.md)).

### 3. Standalone On-Chain Verification CLI (fail-closed)
Any judge or user can verify a payment transaction directly against the Aevum RPC with zero external dependencies:
```bash
node verify/verify.mjs 0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17
node verify/verify.mjs <txHash> --rpc <url> --contract <ShopBillPay> --tusd8 <token>
node --test verify/verify.test.mjs        # 12 offline unit + CLI exit-code tests
```
Exit code `0` only when the receipt succeeded, contains a well-formed `BillPaid` from the allowlisted `ShopBillPay` (`0xb0da…26a5` by default, overridable with `--contract`), **and** an exact `tUSD8` `Transfer` from payer → merchant for the settled amount. Anything else (missing receipt, reverted tx, untrusted emitter, mismatched/missing transfer, malformed log, RPC error) prints `INVALID / UNPROVEN` and exits `1`.

### 4. Frontend Build & E2E Tests
```bash
cd web
npm run build            # tsc + vite build
npx playwright test      # 4 Playwright E2E tests (demo checkout, edge cases, ?pay= deep link, Z-report CSV)
```

---

## 🧭 v2 Upgrade Status (IMPROVEMENT_ROADMAP.md)

| Roadmap item | Status |
| :--- | :--- |
| **P0.1** Hardened fail-closed `verify.mjs` | ✅ Done + 12 tests |
| **P0.2** `billId` uniqueness (`BillIdAlreadyUsed`, immutable records) | ✅ Done in source + tests |
| **P0.3** Registered vs Verified shops (`isVerified`, `verifyMerchant`, reset on self-edit) + UI badge | ✅ Done in source + tests |
| **P1.4** Hosted demo URL | ⚠️ Not deployed (no hosting account connected). `web/vercel.json` + `npm run build` are ready; the in-app **Interactive Tour (Demo Mode)** gives a zero-wallet walkthrough locally. |
| **P1.5** 1-signature EIP-2612 `payWithPermit` + UI permit flow with approve/pay fallback | ✅ Done in source + tests (incl. live-tUSD8 fork test) |
| **P2.6** Expanded Foundry tests (unit, fuzz, invariant, live fork) + Playwright E2E | ✅ Done |
| **P2.7** Daily Z-Report CSV from ≤900-block chunked `eth_getLogs` in Shop POS | ✅ Done + E2E test |
| **Redeploy v2 contracts to Aevum Testnet** | ⚠️ Not done (needs funded deployer key; v1 contracts are immutable). Until redeploy, the live web app transparently falls back to legacy `getMerchant` and approve+pay. |

### v2 contract functions (after redeploy)
- `ShopBillPay.payWithPermit(bill, merchantSig, permitDeadline, v, r, s)` — one transaction using tUSD8's EIP-2612 permit (`name = "tUSD8"`, `version = "2"`), skipping the permit step if allowance is already set (front-run safe).
- `ShopBillPay` reverts `BillIdAlreadyUsed(billId)` if a `billId` was already settled under any nonce.
- `MerchantRegistry.isVerified(address)`, `verifyMerchant(address,bool)` (owner only); `Merchant` tuple gains a trailing `isVerified` field; self-editing resets verification.
- Deploy script registers the demo shop via `registerMerchantByAdmin` so it starts verified.

---

## 📜 Deployed Contracts & Explorer Proof

| Contract | Address | Explorer Link |
| :--- | :--- | :--- |
| **`tUSD8` Stablecoin** | `0x456569838f1d43009A91ebA4263147Afd7233483` | [View Explorer](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **`MerchantRegistry`** | `0xB3Ac490b043c468706CE67029C1d63640D085BCa` | [View Explorer](https://explorer-test.qday.info/address/0xB3Ac490b043c468706CE67029C1d63640D085BCa) |
| **`ShopBillPay`** | `0xB0da9c9A611E16FF10904C649bA6771277ca26A5` | [View Explorer](https://explorer-test.qday.info/address/0xB0da9c9A611E16FF10904C649bA6771277ca26A5) |

- **Live Payment Proof**: [`0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17`](https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17) (Block `#4184566`, `$2.00 tUSD8` settled)
- **Evidence Files**: [evidence/contracts.md](evidence/contracts.md) · [evidence/transactions.md](evidence/transactions.md) · [evidence/explorer-proof.md](evidence/explorer-proof.md)

---

## 🛡️ Security & Build Hygiene

- **Zero Secrets**: No private keys, mnemonics, or `.env` secrets exist in git history.
- **Shanghai EVM**: Fully verified for Shanghai opcode compatibility.
- **Log Query Chunking**: Adheres to the Aevum RPC 1,000-block `eth_getLogs` restriction.

---

## 🛣️ Roadmap
- **Phase 1 (Shipped)**: EIP-712 signed bills, on-chain settlement, 3-way match, zero-dep verification CLI.
- **Phase 2 (Mainnet)**: Passkey / Session-key budgets for shop cashier staff, multi-token routing (tQDAY / USDC).
- **Phase 3**: Automated tax receipt generation and POS hardware terminal printer integrations.
