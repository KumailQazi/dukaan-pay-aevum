# Threat Model & Security Posture — Dukaan Pay

## 1. Scope & Trust Assumptions
- **User Roles**: Merchant (creates bills), Customer (approves and pays bills).
- **Public Infrastructure**: QDay Aevum Testnet node RPC (`https://rpc-test.qday.info`), `tUSD8` ERC-20 contract (`0x456569838f1d43009A91ebA4263147Afd7233483`).

---

## 2. Attack Vectors & Mitigations

### 2.1. Payee Impersonation / Address Poisoning
- **Threat**: Attacker creates lookalike address or tampers with the payment QR code to redirect customer stablecoins.
- **Mitigation**:
  - The `MerchantRegistry` maps the merchant address to a human-readable display name ("Mary's Chai & Groceries").
  - The customer UI verifies this name on-chain before the wallet prompt opens.
  - The EIP-712 typed signature proves the bill originated from the registered merchant.

### 2.2. Bill Tampering (Amount Alteration)
- **Threat**: Intermediary or customer alters bill amount from $40.00 to $0.01 in the URL or payload.
- **Mitigation**:
  - The signed bill carries `amount` inside the EIP-712 hash struct.
  - Mutating the amount causes `ECDSA.recover(intentHash, sig)` to fail signature validation, reverting with `BadSignature()`.
  - The client UI additionally runs local signature verification before initiating any wallet interaction.

### 2.3. Signature Replay & Double Settlement
- **Threat**: Merchant or malicious party replays a legitimate customer payment signature across multiple blocks or invoices.
- **Mitigation**:
  - Every bill contains a unique `billId` and sequential per-merchant `nonce`.
  - The contract checks `isIntentSettled[intentHash]` and `isNonceUsed[merchant][nonce]`.
  - Once paid, any subsequent call reverts with `NonceUsed` or `BillAlreadyPaid`.

### 2.4. Expiration / Zombie Bills
- **Threat**: An open bill is paid hours or days later after exchange rates or inventory availability changed.
- **Mitigation**:
  - Each bill defines an explicit `deadline` timestamp (e.g. 15 minutes).
  - The contract enforces `block.timestamp <= bill.deadline`, reverting with `BillExpired(deadline, blockTime)`.

### 2.5. Fee-on-Transfer / Deflationary Token Traps
- **Threat**: A token takes a tax on transfer, resulting in the merchant receiving less than the invoice total.
- **Mitigation**:
  - Contract measures `balanceAfter - balanceBefore` and strictly checks `== bill.amount`, reverting with `FeeOnTransferToken()` otherwise.

### 2.6. EVM Incompatibility
- **Threat**: Deploying Cancun bytecode triggers invalid opcodes on Aevum Testnet.
- **Mitigation**:
  - Compiler is hard-pinned to `shanghai` in `foundry.toml`.
