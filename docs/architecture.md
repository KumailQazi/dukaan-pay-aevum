# Dukaan Pay — System Architecture

Dukaan Pay delivers an end-to-end verifiable payment system built for retail merchants and small shops using **tUSD8** on **QDay Aevum Testnet**.

---

## The Three Architecture Bands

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

---

## Core Invariants Enforced On-Chain
1. **Cryptographic Anti-Tamper**: The bill payload cannot be modified by the customer or an intermediary. Any change in amount, memo, or deadline causes `ECDSA.recover` to return an address that does not match the merchant.
2. **Double-Spend & Replay Defense**:
   - `intentHash = _hashTypedDataV4(structHash)`
   - Settled intent hashes are tracked permanently in `isIntentSettled[intentHash]`.
   - Each merchant maintains a sequential `nonce`, preventing identical replay.
3. **Exact Token Deltas**:
   - The contract verifies `balanceAfter - balanceBefore == bill.amount`, preventing fee-on-transfer surprises or token drainage.
4. **Shanghai EVM Compatibility**:
   - Bytecode strictly targets Shanghai EVM to ensure flawless execution on QDay Aevum nodes without invalid opcode failures.
