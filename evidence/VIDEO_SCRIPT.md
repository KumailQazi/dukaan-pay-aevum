# Dukaan Pay — Live On-Chain Submission Video Script (95s / 6 Scenes)

- **Voiceover Production**: Directed by `maya2-audio-producer` (`maya2-tts` style normalization, ~155 WPM). *(Synthesized locally via macOS `say -v Daniel` + `afconvert` AAC because `maya3` requires Linux + NVIDIA CUDA 12.8 GPU).*
- **Video Capture**: Live Chrome CDP interactions against **real deployed smart contracts** (`LocalUSD8`, `MerchantRegistry`, `ShopBillPay`) running on a local **Shanghai EVM** node (`Chain ID 44005`, `http://127.0.0.1:8545`), plus real `verify.mjs`, `forge test`, and QDay Aevum Explorer (`04-aevum-explorer-tx.png`) proofs.

---

### Scene 1 — Hook & Problem (`0:00–0:12`)
> Most crypto checkouts break for local shops... editable amounts, merchant gas friction, and spoofable receipts. Dukaan Pay brings four pillars... zero-gas signed bills, verified payees, exact balance deltas, and serverless proof.

### Scene 2 — Use Case 1: Shop POS Terminal (`0:12–0:29`)
> In the Shop P-O-S terminal, Mary enters two kilograms of Basmati Rice, one liter of Mustard Oil, for twelve dollars and fifty cents in T-U-S-D-eight. She signs off-chain via E-I-P seven-twelve using Local Anvil Merchant zero... spending zero gas to generate the Q-R code.

### Scene 3 — Use Case 2: Live On-Chain Verified Payment (`0:29–0:47`)
> On the pay tab, Merchant Registry verifies Mary's Chai and Groceries, Shop four, Anarkali, Lahore. Local Anvil Customer one shows real T-U-S-D-eight funds. Approve and Shop Bill Pay dot pay settle on Shanghai E-V-M, chain four four zero zero five... returning a three-way match receipt, plus twelve dollars and fifty cents for Mary, and lower customer balance.

### Scene 4 — Use Case 3: Security Edge Cases Live (`0:47–1:03`)
> Next, live security edge cases... Clicking Test Double-Pay triggers a real on-chain Nonce Used or Bill Already Paid revert, linking straight to the earlier receipt. Clicking Tamper Amount, one dollar... triggers pre-flight Bad Signature rejection before any transaction is sent.

### Scene 5 — Use Case 4: Serverless Proof & Explorer (`1:03–1:22`)
> Even offline, receipts remain provable... Clicking Verify Live Receipt opens Verify Proof, decoding the real Bill Paid event and matching T-U-S-D-eight Transfer on-chain... while node verify slash verify dot M-J-S prints, Valid Dukaan Pay Receipt Independently Proven, matching our verified live Q-Day Aevum Explorer transaction.

### Scene 6 — Engineering & Roadmap (`1:22–1:35`)
> Engineered for Shanghai E-V-M with six out of six Foundry tests passing... Next up, cashier session keys, freelancer milestone invoices, and a safe A-I payment helper. Try Dukaan Pay on Q-Day Aevum today.
