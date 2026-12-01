# Dukaan Pay — Next-Phase Implementation & Submission Plan

This plan captures the remaining execution steps to move from our verified local stack to a finalized, Aevum-deployed, and freshly packaged DoraHacks submission.

---

## Phase 1: Local Testing Stack Verification (Immediate)
- **Goal**: Spin up the real local Shanghai EVM system so you can test every flow interactively in the browser.
- **Steps**:
  1. Start Anvil (`anvil --hardfork shanghai --chain-id 44005 --port 8545 --block-time 1`).
  2. Deploy `LocalUSD8`, `MerchantRegistry`, and `ShopBillPay` via [`contracts/script/DeployLocal.s.sol`](contracts/script/DeployLocal.s.sol).
  3. Confirm `web/.env.local` (gitignored) points to the deployed local addresses and start Vite (`npm run dev -- --port 5173`).
  4. Verify all 4 use cases at `http://localhost:5173/`:
     - Shop POS (`?tab=merchant`) zero-gas EIP-712 signing & QR generation.
     - Customer Pay (`?tab=pay`) live `MerchantRegistry` lookup + real `approve` / `pay` settlement.
     - Security edge cases (`Test Double-Pay` on-chain revert + `1. Tamper Amount ($1.00)` pre-flight `BadSignature`).
     - Serverless proof (`Verify Proof` tab + `node verify/verify.mjs <txHash> http://127.0.0.1:8545 <tusd8>`).

---

## Phase 2: MetaMask Balance Check & Live QDay Aevum Testnet Deployment
- **Goal**: Move from local Anvil to live transactions visible on `https://explorer-test.qday.info/`.
- **Steps**:
  1. **Balance Check**: Provide your public MetaMask `0x...` address *(no private key or seed phrase)* to query `tQDAY` gas and `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`) balances via `https://rpc-test.qday.info`. If empty, claim from `https://faucet.qday.info/en`.
  2. **Deploy Contracts (`shanghai` EVM)**: Run [`./real-testing/deploy-aevum.sh`](real-testing/deploy-aevum.sh) with a funded throwaway `DEPLOYER_PRIVATE_KEY` in your shell to deploy `MerchantRegistry` and `ShopBillPay` to Chain `44005`.
  3. **Wire Frontend**: Save the deployed addresses in `web/.env` (gitignored) and restart Vite.
  4. **Execute Live Testnet Proofs**:
     - Sign a `$12.50` bill from Merchant MetaMask (`0` gas).
     - Approve and pay from Customer MetaMask, then click **Validate on Aevum Block Explorer**.
     - Verify independently via `node verify/verify.mjs <REAL_TX_HASH>`.
  5. **Update Evidence**: Record deployed contract addresses and live Aevum transaction hashes in [`evidence/contracts.md`](evidence/contracts.md), [`evidence/transactions.md`](evidence/transactions.md), and [`README.md`](README.md).

---

## Phase 3: Hygiene Audit, Git Commit & Final Submission ZIP
- **Goal**: Produce a clean, verifiable repository snapshot and submission archive.
- **Steps**:
  1. **Security & Build Checks**:
     - Verify zero `.env`, private keys, or mnemonics are staged (`git status`).
     - Run `cd contracts && forge test -vvv` (`6/6` passing under `shanghai`).
     - Run `cd web && npm run build` (`tsc && vite build` clean).
  2. **Commit & Pin Source**:
     - Commit all updates (`PROJECT_PLAYBOOK.md`, `real-testing/`, `real-testing-readme.md`, `dukaan-pay-submission-demo.mp4`, updated `web/src/`, `verify/verify.mjs`, and screenshots).
     - Update [`evidence/commit.txt`](evidence/commit.txt) with the exact `HEAD` commit hash and commit it.
  3. **Rebuild Archive**:
     - Package `dukaan-pay-submission.zip` (and copy to `~/Downloads/dukaan-pay-submission.zip`), excluding `web/node_modules/`, `contracts/cache/`, and `.git/`.
