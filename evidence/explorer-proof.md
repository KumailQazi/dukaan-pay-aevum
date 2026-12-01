# Explorer Proof — Live QDay Aevum Testnet Settlement

- **Explorer Transaction**: [https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17](https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17)
- **Explorer API Endpoint**: `https://explorer-test.qday.info/api/v2/transactions/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17`
- **Network**: QDay Aevum Testnet (`44005` / `0xABE5`)
- **Block Number**: `4184566`
- **Block Hash**: `0x19408617e1452af77418a301316b3f149c7a28f07be14105ff8b0f5645a8a077`
- **Timestamp**: `2026-11-26T15:33:20.000Z`
- **Status**: `SUCCESS (0x1)`
- **Gas Used**: `163937`

## Token Transfer Proof (Explorer API)

- **Token**: `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`, 6 decimals)
- **From (Payer)**: `0xF297AD7e59707Cd80BA967f1Af05914C93aa311E`
- **To (Merchant)**: `0x5bb58eb309A3cC7e0e8c15B14d71466b28E22bA0`
- **Value**: `2000000` raw units (`$2.00 tUSD8`)
- **Settlement Contract**: [`0xB0da9c9A611E16FF10904C649bA6771277ca26A5`](https://explorer-test.qday.info/address/0xB0da9c9A611E16FF10904C649bA6771277ca26A5) (`ShopBillPay`)

## Verification Script Output (`verify/verify.mjs`)

```text
============================================================
    DUKAAN PAY — ON-CHAIN PROOF VERIFICATION ENGINE
============================================================
Target Network : QDay Aevum Testnet (Chain ID 44005)
HTTPS RPC Node : https://rpc-test.qday.info
Transaction    : 0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17

Block Number   : 4184566
Gas Used       : 163937
Status         : SUCCESS (0x1)

------------------- PROVEN SHOP-BILL RECEIPT -------------------
ShopBillPay     : 0xb0da9c9a611e16ff10904c649ba6771277ca26a5
Bill ID (Ref)   : 0x4da8b33cf491d27f74654ead03dbbcfc2217f120c538c92f6dc83657f9c5470e
Intent Hash     : 0xd74f121984de055d9529c2cfaa5f8b8cbb48dd1ada088240725b3edbf2fb76ff
Merchant Address: 0x5bb58eb309a3cc7e0e8c15b14d71466b28e22ba0
Payer Address   : 0xf297ad7e59707cd80ba967f1af05914c93aa311e
Amount Settled  : $2.00 tUSD8 (2000000 raw units)
Paid Timestamp  : 2026-11-26T15:33:20.000Z
tUSD8 Transfer  : MATCHED (Exact 6-dp token delta)
Explorer Link   : https://explorer-test.qday.info/tx/0x6b386d030e433530e67224bb1f51ae186eec57fa732eec9bd321e3a1d4c60f17
----------------------------------------------------------------

  VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN
```
