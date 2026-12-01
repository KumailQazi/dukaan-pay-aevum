# Real Testing & Live Aevum Explorer Validation Guide

This folder contains everything needed to move from **Demo Wallet (`Local Sim`)** to **real on-chain transactions** verified on the **QDay Aevum Block Explorer** (`https://explorer-test.qday.info/`).

---

## Why `(Local Sim)` Transactions Don't Appear on Explorer

- When you click **Use Demo Wallet (Instant Test Mode)**—or when `VITE_SHOP_BILL_PAY_ADDRESS` is unset (`0x0000...0000`)—[Pay.tsx](../web/src/screens/Pay.tsx) runs a local browser simulation and generates a random hash labeled `(Local Sim)`.
- Simulated hashes are **never broadcast** to QDay Aevum Testnet, so `explorer-test.qday.info` will report *"unable to locate this transaction hash"*.
- When you deploy the contracts and pay with **MetaMask** on Chain `44005`, the **Payment Confirmed** card displays a **"Validate on Aevum Block Explorer"** button linking directly to `https://explorer-test.qday.info/tx/<txHash>`.

---

## Live Verified Reference URLs (Already On-Chain)

- **Live `tUSD8` Transfer on Aevum Explorer (Block `#4078710`, `0.3 tUSD8`)**:  
  https://explorer-test.qday.info/tx/0x2c246bfab077c82e479829ef317e2186663cb6bb4ab292ccfdae30b1276f98ce
- **Official `tUSD8` Stablecoin Contract on Aevum Explorer (6 Decimals)**:  
  https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483

---

## Step-by-Step: Broadcast & Validate Your Own `$12.50` Payment

### 1. Network & Wallet Setup
Add **QDay Aevum Testnet** to MetaMask (using **throwaway test wallets only**—never real funds or committed keys):

| Field | Value |
| :--- | :--- |
| **Network Name** | QDay Aevum Testnet |
| **HTTPS RPC URL** | `https://rpc-test.qday.info` |
| **Chain ID** | `44005` (`0xABE5`) |
| **Currency Symbol** | `tQDAY` |
| **Block Explorer** | `https://explorer-test.qday.info/` |
| **tUSD8 Token** | `0x456569838f1d43009A91ebA4263147Afd7233483` (`6` decimals) |

Create 3 throwaway accounts (**Merchant**, **Customer**, **Reserve**) and claim test `tQDAY` (for gas) and `tUSD8` (for payments) from the faucet:
- Web Faucet: https://faucet.qday.info/en

---

### 2. Deploy `MerchantRegistry` and `ShopBillPay` (Shanghai EVM)
Run the deployment script from `contracts/` (or use [`./deploy-aevum.sh`](./deploy-aevum.sh)):

```bash
cd contracts
DEPLOYER_PRIVATE_KEY=0xYOUR_THROWAWAY_KEY \
  forge script script/Deploy.s.sol:DeployScript \
  --rpc-url https://rpc-test.qday.info \
  --broadcast
```

Save the two printed contract addresses from the output:
- `MerchantRegistry deployed at: 0x...`
- `ShopBillPay deployed at: 0x...`

> **Note:** `Deploy.s.sol` automatically registers `"Mary's Chai & Groceries"` for the deployer address. If your Merchant POS wallet uses a different address, call `registerMerchant(name, location, category)` from that wallet first, or `ShopBillPay.pay()` will revert with `UnknownMerchant`.

---

### 3. Configure `web/.env`
Create `web/.env` (gitignored—never commit it) with your deployed addresses:

```env
VITE_CHAIN_ID=44005
VITE_RPC_URL=https://rpc-test.qday.info
VITE_BLOCK_EXPLORER=https://explorer-test.qday.info/
VITE_TUSD8_ADDRESS=0x456569838f1d43009A91ebA4263147Afd7233483
VITE_MERCHANT_REGISTRY_ADDRESS=0xYOUR_DEPLOYED_REGISTRY_ADDRESS
VITE_SHOP_BILL_PAY_ADDRESS=0xYOUR_DEPLOYED_SHOP_BILL_PAY_ADDRESS
```

Restart the frontend dev server so Vite picks up `web/.env`:
```bash
cd web && npm run dev -- --port 5173
```

---

### 4. Execute & Validate Live On-Chain Payment
1. Open `http://localhost:5173/?tab=merchant` with your **Merchant** MetaMask wallet.
2. Enter items and `$12.50` `tUSD8`, then click **Sign Bill (0 Gas for Shop)** (MetaMask signs off-chain via EIP-712—costs `0 tQDAY`).
3. Click **Open Customer Pay Screen**, switch MetaMask to your **Customer** wallet (holding `tQDAY` + `tUSD8`), and click **Connect Wallet to Pay**.
4. Click **Pay `$12.50` in tUSD8**:
   - MetaMask prompt #1: `tUSD8.approve(ShopBillPay, 12500000)` (if current allowance is lower).
   - MetaMask prompt #2: `ShopBillPay.pay(bill, merchantSig)`.
5. Once confirmed on-chain, click **Validate on Aevum Block Explorer** on the receipt card to inspect the live `BillPaid` event and `tUSD8` transfer at `https://explorer-test.qday.info/tx/<txHash>`.

---

### 5. Verify Independently via CLI (`verify.mjs`)
Run the zero-dependency proof verifier on your real transaction hash:
```bash
node verify/verify.mjs <YOUR_REAL_TX_HASH>
```
And verify in the **Verify Proof** tab (`http://localhost:5173/?tab=verify`).
