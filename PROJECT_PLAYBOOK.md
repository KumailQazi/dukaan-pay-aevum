# Dukaan Pay — Simple Master Playbook

> **The 10-Second Idea:** A shopkeeper signs a bill off-chain (zero gas), the customer pays that exact signed bill in `tUSD8` on QDay Aevum Testnet, and anyone can prove the payment from the blockchain alone—no server required.

---

## Where to Check Each Topic in This Repo

Use this table whenever you want to jump straight to the exact source of truth:

| What you want to check | Start here (Simple) | Deep technical files |
| :--- | :--- | :--- |
| **Business Use Cases & Value** | [Section 1 below](#1-business-use-cases-who-this-is-for--why) | [Dukaan-Pay-Implementation-Plan.html](Dukaan-Pay-Implementation-Plan.html), [DUKAAN_PAY_ANALYSIS.md](DUKAAN_PAY_ANALYSIS.md), [README.md](README.md) |
| **Complete Workflow (User + Chain)** | [Section 2 below](#2-complete-workflow-counter-to-proof) | [docs/architecture.md](docs/architecture.md), [web/src/screens/Merchant.tsx](web/src/screens/Merchant.tsx), [web/src/screens/Pay.tsx](web/src/screens/Pay.tsx) |
| **Tech Stack & Versions** | [Section 3 below](#3-tech-stack-at-a-glance) | [contracts/foundry.toml](contracts/foundry.toml), [web/package.json](web/package.json), [web/src/chains/aevum.ts](web/src/chains/aevum.ts) |
| **Engineering Decisions (Why)** | [Section 4 below](#4-engineering-decisions-the-why) | [docs/decisions.md](docs/decisions.md), [docs/threat-model.md](docs/threat-model.md), [contracts/src/ShopBillPay.sol](contracts/src/ShopBillPay.sol) |
| **Test & Proof Evidence** | [evidence/transactions.md](evidence/transactions.md) | [evidence/contracts.md](evidence/contracts.md), [verify/verify.mjs](verify/verify.mjs), [contracts/test/ShopBillPay.t.sol](contracts/test/ShopBillPay.t.sol) |

---

## The 30-Second Mental Model: "A Wax-Sealed Paper Bill"

To remember the whole system without memorizing code, picture a **wax-sealed paper bill**:

1. **Conventional crypto checkout** = A blank check. The customer types the amount in their browser. Nothing proves the shop asked for that amount, and "Paid" is just a green icon on a website.
2. **Dukaan Pay** = The shop writes the bill (`$12.50 for 2 kg Basmati Rice, 1 L Mustard Oil`), stamps it with a cryptographic **EIP-712 wax seal** (free, no gas), and shows a QR code.
   - Change **one digit** of the bill $\rightarrow$ the wax seal breaks (`BadSignature`), and the app blocks it before your wallet opens.
   - Pay **twice** $\rightarrow$ the contract blocks it (`NonceUsed` / `BillAlreadyPaid`).
   - **Verify later** $\rightarrow$ check the signed intent, the on-chain `BillPaid` event, and the exact `tUSD8` balance delta.

---

## 1. Business Use Cases (Who This Is For & Why)

### Primary Use Case (Built & Tested)
**Verified Small-Shop POS Payments ("Dukaan Pay")**
- **Audience**: Micro-merchants, neighborhood grocers, cafes, and market stalls accepting stablecoins (`tUSD8`).
- **Pain Solved**:
  1. **Zero Gas Onboarding for Shops**: A shopkeeper does not need `tQDAY` gas tokens just to generate a bill or QR code. Only the customer pays gas when settling.
  2. **Confirmation of Payee (No Wrong-Address Anxiety)**: [`MerchantRegistry.sol`](contracts/src/MerchantRegistry.sol) maps merchant addresses to verified shop names (e.g., `"Mary's Chai & Groceries"`), and `ShopBillPay.sol` enforces that only registered merchants can be paid. *(Note: in the current demo UI `Pay.tsx`, `merchantName` defaults to `'Mary Chai & Groceries'` until live registry reads are wired to a deployed registry address.)*
  3. **Tamper-Proof Totals**: Prevents customers from underpaying a bill (e.g., altering `$12.50` to `$1.00`) and prevents merchants from disputing what was paid.
  4. **Instant Dispute Resolution**: Anyone can inspect a settled transaction hash directly via public Aevum RPC using [`verify/verify.mjs`](verify/verify.mjs)—even if our website is offline.

### How It Compares to a Default Crypto Checkout

| Situation | Typical Hackathon Checkout | Dukaan Pay |
| :--- | :--- | :--- |
| **Setting the price** | Customer browser input field | Signed off-chain by the merchant (`EIP-712`) |
| **Payee identity** | Raw `0x...` address | Registered shop identity enforced by `MerchantRegistry.sol` |
| **Shop needs gas to bill?** | Yes (if bills live on-chain) | **No (0 gas)** |
| **Proof of payment** | Client-side `isPaid = true` | `BillPaid` event + balance-delta check + standalone `verify.mjs` |
| **Cancel / Double-pay** | Crash or generic error | Calm cancel screen or named-reason alert |

### Future Business Extensions (Roadmap, Deliberately Out of Scope for v1)
- **Staff Cashier Budgets**: ERC-4337 / session keys so employees can sign bills or issue refunds within capped daily limits.
- **Freelancer / B2B Invoices**: Same signed-intent + deadline model for milestone payments.
- **AI Shopping Helper**: An AI assistant paying only pre-registered merchants under strict per-bill caps.

---

## 2. Complete Workflow (Counter to Proof)

### A. End-to-End Payment Sequence (3 Bands)

```mermaid
sequenceDiagram
    autonumber
    actor Shop as Shop POS tab (?tab=merchant)
    actor Buyer as Customer UI tab (?tab=pay)
    participant Wallet as EVM Wallet (Chain 44005)
    participant Contract as ShopBillPay.sol and Registry
    participant Token as tUSD8 (6 decimals)
    participant CLI as verify.mjs (No Backend)

    Note over Shop,Buyer: Band 1 - Off-Chain Intent (Zero Gas for Shop)
    Shop->>Shop: Enter memo & amount ($12.50 = 12,500,000 units)
    Shop->>Wallet: Sign EIP-712 Bill (merchant, amount, billId, issuedAt, deadline, nonce, memo)
    Shop-->>Buyer: Generate QR Code & pass signed bill to Customer UI

    Note over Buyer,Token: Band 2 - On-Chain Settlement (Aevum Testnet)
    Buyer->>Wallet: Check chainId == 44005 (1-click switch if wrong)
    Buyer->>Buyer: On Pay click, run local verifyTypedData() tamper check
    Buyer->>Wallet: Call pay(bill, merchantSig) (requires prior tUSD8 allowance)
    Wallet->>Contract: Execute pay()
    Contract->>Contract: Check amount > 0, deadline, registry, nonce, intentHash & ECDSA signer
    Contract->>Token: safeTransferFrom(customer, merchant, amount)
    Contract->>Contract: Assert merchant balance delta == bill.amount
    Contract-->>Buyer: Emit BillPaid(billId, merchant, payer, amount, paidAt, intentHash)

    Note over Buyer,CLI: Band 3 - Independent Serverless Proof
    Buyer-->>Buyer: Show Confirmed Receipt + Explorer Link
    CLI->>Contract: node verify/verify.mjs txHash (queries public RPC only)
    CLI-->>CLI: Decode BillPaid & print VERDICT
```

### B. The 7 Customer UI States (`web/src/screens/Pay.tsx`)

Every customer outcome has a designed screen in `PaymentUIState`:

```mermaid
stateDiagram-v2
    [*] --> BILL_LOADED: Load bill details
    BILL_LOADED --> WRONG_NETWORK: chainId != 44005
    WRONG_NETWORK --> BILL_LOADED: 1-click switch to Aevum
    BILL_LOADED --> REVERTED_WITH_REASON: Local tamper check fails
    BILL_LOADED --> WAITING_FOR_WALLET: Click Pay (button disabled)
    WAITING_FOR_WALLET --> REJECTED_BY_USER: User cancels in wallet
    REJECTED_BY_USER --> BILL_LOADED: Review bill again
    WAITING_FOR_WALLET --> SUBMITTED_CONFIRMING: Tx sent (show hash + explorer)
    WAITING_FOR_WALLET --> REVERTED_WITH_REASON: Wallet/RPC call fails before submit
    SUBMITTED_CONFIRMING --> CONFIRMED: Receipt status == success
    SUBMITTED_CONFIRMING --> REVERTED_WITH_REASON: Contract reverts on-chain
    REVERTED_WITH_REASON --> BILL_LOADED: Back to bill
```

### C. How Proof Works Across Contract & CLI
1. **Contract-enforced settlement (`ShopBillPay.sol`)**: Verifies the merchant's EIP-712 signature (`intentHash`), enforces `MerchantRegistry.isRegistered`, checks `tUSD8` balance delta (`balanceAfter - balanceBefore == bill.amount`), and emits `BillPaid`.
2. **Independent CLI (`verify/verify.mjs`)**: Queries `eth_getTransactionReceipt` directly from `https://rpc-test.qday.info` and decodes `BillPaid` (`billId`, `merchant`, `payer`, `amount` in 6 decimals) with zero backend or npm dependencies.

---

## 3. Tech Stack at a Glance

| Layer | Technology | Exact Role in Dukaan Pay | Source File |
| :--- | :--- | :--- | :--- |
| **Blockchain** | QDay Aevum Testnet (`44005` / `0xABE5`) | Settlement layer via HTTPS RPC (`https://rpc-test.qday.info`) | [web/src/chains/aevum.ts](web/src/chains/aevum.ts) |
| **Stablecoin** | `tUSD8` (`0x4565...3483`, **6 decimals**) | Payment currency (`$1.00 = 1,000,000` raw units) | [web/src/lib/contracts.ts](web/src/lib/contracts.ts) |
| **Smart Contracts** | Solidity `0.8.24` (`evm_version = "shanghai"`) | `ShopBillPay.sol` + `MerchantRegistry.sol` | [contracts/foundry.toml](contracts/foundry.toml) |
| **Contract Security** | OpenZeppelin Contracts `v5.1.0` | `EIP712`, `ECDSA`, `SafeERC20`, `ReentrancyGuard`, `Ownable2Step` | [contracts/src/ShopBillPay.sol](contracts/src/ShopBillPay.sol) |
| **Contract Testing** | Foundry (`forge`) | 6 unit/invariant tests + deployment script | [contracts/test/ShopBillPay.t.sol](contracts/test/ShopBillPay.t.sol) |
| **Frontend UI** | Vite `5.4`, React `18.3`, TypeScript `5.6` | 3-tab SPA (`?tab=pay`, `?tab=merchant`, `?tab=verify`) | [web/package.json](web/package.json) |
| **Web3 Client** | Viem `2.21` + EIP-1193 (`window.ethereum`) | `signTypedData`, `verifyTypedData`, chain switch, tx receipts | [web/src/lib/bill.ts](web/src/lib/bill.ts) |
| **Styling & QR** | Tailwind CSS `3.4`, `qrcode.react`, `lucide-react` | Mobile-first UI and POS QR code generation | [web/src/screens/Merchant.tsx](web/src/screens/Merchant.tsx) |
| **Proof CLI** | Native Node.js `fetch` (zero npm packages) | Independent judge verification against public RPC | [verify/verify.mjs](verify/verify.mjs) |

---

## 4. Engineering Decisions (The "Why")

| Decision | Why We Chose It | Alternative Rejected | Trade-off / Guardrail |
| :--- | :--- | :--- | :--- |
| **ADR-01: Off-Chain EIP-712 Signing** | Shops pay **0 gas** and get instant QR codes; amount is cryptographically locked. | Writing every bill on-chain via a `createBill()` tx | Requires passing the signed payload (QR/in-app state) to the customer. |
| **ADR-02: Pin EVM to `shanghai`** | Aevum Testnet rejects Cancun opcodes (`MCOPY`, `TSTORE`) with invalid opcode errors. | Default Solidity `cancun` target | Must keep `evm_version = "shanghai"` in `foundry.toml`. |
| **ADR-03: Zero-Backend Proof + `verify.mjs`** | Judges can verify any payment with public RPC even if our hosting fails. | Postgres DB + The Graph subgraph | History queries must read by tx hash or chunk `eth_getLogs` to $\le 1,000$ blocks. |
| **ADR-04: Strict 6 Decimals + Balance Delta Check** | `tUSD8` uses 6 decimals (`10^6`), not 18; balance delta defeats fee-on-transfer tokens. | Standard `18`-decimal `parseEther` / trusting `transferFrom` return | Always format/parse via `formatTUSD8` / `parseTUSD8`. |
| **ADR-05: Direct `viem` + `window.ethereum`** | Lightweight bundle and deterministic control over all 7 UX states without provider bloat. | Heavy multi-wallet SDK wrappers or backend signers | Assumes an injected EIP-1193 browser wallet (e.g., MetaMask). |
| **ADR-06: Named Custom Errors + Per-Merchant Nonce** | Every failure maps to explicit Solidity errors (`BadSignature`, `BillExpired`, `BillAlreadyPaid`, `NonceUsed`, `UnknownMerchant`, `FeeOnTransferToken`, plus `ZeroAmount`, `InvalidMerchant`, `TokenTransferFailed`). | Generic `require(..., "error")` strings | Cheaper gas on Shanghai; UI explicitly formats `BillAlreadyPaid` & `BillExpired` with fallback for others. |

---

## 5. One-Minute Cheat Sheet (Easy to Retain)

Remember **4 – 3 – 6 – 7**:
- **4 Pillars**: Signed bill (0 shop gas) · Exact balance-delta match · No-backend proof (`verify.mjs`) · One bill, one payment window.
- **3 Network Facts**: Chain **`44005`** (`0xABE5`) · **`shanghai`** EVM · `tUSD8` has **`6` decimals**.
- **6 Core Demo Reverts** *(of 9 defined errors)*: `BadSignature`, `BillExpired`, `BillAlreadyPaid`, `NonceUsed`, `UnknownMerchant`, `FeeOnTransferToken` (+ `ZeroAmount`, `InvalidMerchant`, `TokenTransferFailed`).
- **7 UI States**: `BILL_LOADED` $\rightarrow$ `WRONG_NETWORK` $\rightarrow$ `WAITING_FOR_WALLET` $\rightarrow$ `REJECTED_BY_USER` $\rightarrow$ `SUBMITTED_CONFIRMING` $\rightarrow$ `CONFIRMED` / `REVERTED_WITH_REASON`.
