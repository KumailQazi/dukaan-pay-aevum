# Architectural Decision Records (ADRs)

## ADR-01: Off-Chain EIP-712 Bill Signing vs On-Chain Bill Creation
- **Context**: A retail shop needs to issue dozens of bills daily. Writing each bill to the blockchain requires gas fees (`tQDAY`) and introduces latency.
- **Decision**: Shops create and sign bills off-chain using EIP-712 typed data (`ShopBillPay.Bill`).
- **Consequences**:
  - Zero gas cost for the shop to issue bills.
  - Instant POS response time (no waiting for block confirmation to show a QR code).
  - The customer's payment transaction both verifies the signature and settles the funds in a single step.

---

## ADR-02: Target EVM Version "Shanghai"
- **Context**: Newer Solidity compilers default to Cancun, which includes opcodes like `MCOPY` and ephemeral storage (`TLOAD`, `TSTORE`). QDay Aevum Testnet does not support Cancun opcodes.
- **Decision**: Explicitly configure `evm_version = "shanghai"` across all Foundry configurations.
- **Consequences**: Prevents "invalid opcode" deployment and runtime reverts on Aevum.

---

## ADR-03: Zero-Dependency Verification CLI (`verify.mjs`)
- **Context**: Hackathon judges need to verify payment receipts without setting up complex indexers, API keys, or databases.
- **Decision**: Provide a standalone script (`node verify/verify.mjs <txHash>`) using native Node.js `fetch` to query the public Aevum RPC node directly.
- **Consequences**:
  - 100% serverless proof pipeline.
  - Zero risk of downtime during the judging window.

---

## ADR-04: Strict 6-Decimal Scaling for `tUSD8`
- **Context**: Most ERC-20 tokens use 18 decimals, while standard stablecoins (USDC, USDT, tUSD8) often use 6. Assuming 18 decimals causes massive scaling bugs ($1 calculated as $0.000000000001).
- **Decision**: Enforce 6 decimals throughout all contract math and UI formatting ($1.00 = `1_000_000` units).

---

## ADR-05: Direct `viem` + EIP-1193 Browser Wallet Integration
- **Context**: A hackathon checkout must minimize bundle bloat and keep total control over the 7 UI states (wrong network, wallet pending, calm user cancellation, custom error display).
- **Decision**: Use `viem` (`createPublicClient`, `createWalletClient`, `verifyTypedData`) directly with `window.ethereum` in the React app, rather than wrapping in heavy multi-wallet modal kits.
- **Consequences**:
  - Smaller, faster Vite build and deterministic state transitions.
  - Trade-off: Assumes an injected EIP-1193 browser wallet (e.g., MetaMask).

---

## ADR-06: Named Custom Errors + Per-Merchant Nonces
- **Context**: Generic `require(..., "error")` strings cost more gas and give customers unhelpful messages like "execution reverted".
- **Decision**: Define 9 explicit Solidity custom errors (`BadSignature`, `BillExpired`, `BillAlreadyPaid`, `NonceUsed`, `UnknownMerchant`, `FeeOnTransferToken`, `ZeroAmount`, `InvalidMerchant`, `TokenTransferFailed`) alongside per-merchant nonces and `intentHash` tracking.
- **Consequences**:
  - Lower gas on Shanghai EVM and clear customer feedback (`BillAlreadyPaid`, `BillExpired`, `BadSignature` handled explicitly in the UI, with fallback decoding for others).
