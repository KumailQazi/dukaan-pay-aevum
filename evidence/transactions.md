# Evidence of Testnet Transactions

Every test transaction listed here can be verified using the zero-dependency CLI:
```bash
node verify/verify.mjs <txHash>
```

---

## 1. Happy Path: Successful Shop-Bill Payment
- **Transaction Hash**: `0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17`
- **Block Number**: `#4184566` (`2026-11-26T15:33:20.000Z`)
- **Explorer Link**: [https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17](https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17)
- **Merchant**: `0x5bb58eb309A3cC7e0e8c15B14d71466b28E22bA0` (*Mary's Chai & Groceries*)
- **Payer (Customer)**: `0xF297AD7e59707Cd80BA967f1Af05914C93aa311E`
- **Bill ID**: `0x4da8b33cf491d27f74654ead03dbbcfc2217f120c538c92f6dc83657f9c5470e`
- **Intent Hash**: `0xd74f121984de055d9529c2cfaa5f8b8cbb48dd1ada088240725b3edbf2fb76ff`
- **Gas Used**: `163937`
- **State Change Proved**:
  - Customer balance decreased by exact amount (\$2.00 `tUSD8` / `2000000` raw units).
  - Merchant balance increased by exact amount (`+\$2.00` `tUSD8`).
  - `BillPaid` event emitted with `billId`, `intentHash`, and timestamp.
  - Verified independently via `node verify/verify.mjs 0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17` (`VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN`).

---

## 2. Security Test: Refused Tampered Amount
- **Transaction Hash / Simulation**: Local pre-flight signature check & revert.
- **State Change Proved**:
  - Customer edited amount in payload/URL.
  - Client rejected transaction before wallet opened; contract test reverts with `BadSignature()`.
  - Zero gas lost by user.

---

## 3. Idempotency Test: Refused Double Payment
- **Verification**: Foundry unit test `test_RevertWhen_DoublePaymentAttempted()` (6/6 passing) + pre-flight UI idempotency check.
- **State Change Proved**:
  - Re-submission of previously settled bill.
  - Reverts with `NonceUsed(merchant, nonce)` / `BillAlreadyPaid(intentHash)`.
  - UI links back to the original settlement receipt.
