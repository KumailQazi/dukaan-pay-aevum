# Evidence of Testnet Transactions

Every test transaction listed here can be verified using the zero-dependency CLI:
```bash
node verify/verify.mjs <txHash>
```

---

## 1. Happy Path: Successful Shop-Bill Payment
- **Transaction Hash**: `0x...`
- **Explorer Link**: `https://explorer-test.qday.info/tx/0x...`
- **State Change Proved**: 
  - Customer balance decreased by exact amount ($12.50 tUSD8 / `12500000` units).
  - Merchant balance increased by exact amount.
  - `BillPaid` event emitted with `billId`, `intentHash`, and timestamp.
  - Bill intent marked settled (`isIntentSettled == true`).

---

## 2. Security Test: Refused Tampered Amount
- **Transaction Hash / Simulation**: Local pre-flight signature check & revert.
- **State Change Proved**:
  - Customer edited amount in payload/URL.
  - Client rejected transaction before wallet opened; contract test reverts with `BadSignature()`.
  - Zero gas lost by user.

---

## 3. Idempotency Test: Refused Double Payment
- **Transaction Hash**: `0x...`
- **State Change Proved**:
  - Re-submission of previously settled bill.
  - Reverted with `NonceUsed(merchant, nonce)` / `BillAlreadyPaid(intentHash)`.
  - UI seamlessly links to the original settlement receipt.
