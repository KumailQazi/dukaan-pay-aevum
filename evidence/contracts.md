# Deployed Contracts — QDay Aevum Testnet

- **Network**: QDay Aevum Testnet
- **Chain ID**: `44005` (`0xABE5`)
- **RPC URL**: `https://rpc-test.qday.info`
- **Block Explorer**: `https://explorer-test.qday.info/`

| Contract Name | Address | Explorer Link | Notes |
| :--- | :--- | :--- | :--- |
| **`tUSD8` Stablecoin** | `0x456569838f1d43009A91ebA4263147Afd7233483` | [View Explorer](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | Official Challenge ERC-20 (6 decimals) |
| **`MerchantRegistry`** | `0xB3Ac490b043c468706CE67029C1d63640D085BCa` | [View Explorer](https://explorer-test.qday.info/address/0xB3Ac490b043c468706CE67029C1d63640D085BCa) | Payee confirmation registry (Block `#4180384`, deploy tx [`0xae935f...ecc6`](https://explorer-test.qday.info/tx/0xae935f5b83d44bfb51ed89e201ee6feceb921ee7d098f7356257af895c23ecc6)) |
| **`ShopBillPay`** | `0xB0da9c9A611E16FF10904C649bA6771277ca26A5` | [View Explorer](https://explorer-test.qday.info/address/0xB0da9c9A611E16FF10904C649bA6771277ca26A5) | Core payment receiver contract (Block `#4180384`, deploy tx [`0x7c13b9...f050`](https://explorer-test.qday.info/tx/0x7c13b99dce8bda7ad529af1f5785cbd3545d8efbaff7a30bb0738d5321e0f050)) |

### Registered Demo Merchant
- **Address**: `0x5bb58eb309A3cC7e0e8c15B14d71466b28E22bA0` (*Mary's Chai & Groceries*, `Shop #4, Anarkali, Lahore`, `Retail & Cafe`)
- **Registration Tx**: [`0x2a7faeac58988fc27df36be864eae2d1e662a619d4bf1ba7e850e23865e2e48e`](https://explorer-test.qday.info/tx/0x2a7faeac58988fc27df36be864eae2d1e662a619d4bf1ba7e850e23865e2e48e) (Block `#4180384`)

### Deployment Bytecode & Compiler Settings
- **Compiler**: Solidity `0.8.24`
- **EVM Target**: `shanghai`
- **Optimizer**: Runs `200`
