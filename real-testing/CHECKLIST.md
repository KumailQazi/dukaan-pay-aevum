# Real Testnet Testing Checklist

## 1. Wallet & Faucet Prep
- [ ] Created 3 throwaway test wallets: **Merchant**, **Customer**, **Reserve**
- [ ] Added QDay Aevum Testnet (Chain ID `44005`, RPC `https://rpc-test.qday.info`) to MetaMask
- [ ] Claimed `tQDAY` gas tokens and `tUSD8` stablecoins from https://faucet.qday.info/en
- [ ] Confirmed zero private keys or `.env` files are tracked by git (`git status`)

## 2. Contract Deployment & Registry
- [ ] `cd contracts && forge test -vvv` passes `6/6` tests with `evm_version = "shanghai"`
- [ ] Deployed `MerchantRegistry` and `ShopBillPay` via `Deploy.s.sol` to Aevum Testnet
- [ ] Recorded deployed addresses + explorer links in [`evidence/contracts.md`](../evidence/contracts.md)
- [ ] Updated `web/.env` with `VITE_MERCHANT_REGISTRY_ADDRESS` and `VITE_SHOP_BILL_PAY_ADDRESS`

## 3. Live On-Chain Flow Validation
- [ ] **Happy Path**: Signed bill with Merchant (0 gas), approved + paid `$12.50 tUSD8` with Customer, opened **Validate on Aevum Block Explorer**, confirmed `BillPaid` event + balance delta
- [ ] **Tamper Attempt**: Clicked `1. Tamper Amount ($1.00)` -> blocked pre-flight with `BadSignature` before MetaMask opened
- [ ] **Double-Pay Attempt**: Re-submitted paid bill -> reverted with `BillAlreadyPaid` / `NonceUsed` and linked to earlier receipt
- [ ] **User Rejection**: Declined MetaMask popup -> calm `Payment Cancelled` screen
- [ ] **CLI Proof**: Ran `node verify/verify.mjs <REAL_TX_HASH>` -> printed `VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN`
- [ ] Updated [`evidence/transactions.md`](../evidence/transactions.md) and [`README.md`](../README.md) with real hashes & addresses
