import { defineChain } from 'viem';

/**
 * Official QDay Aevum Testnet Chain Definition
 */
export const aevumTestnet = defineChain({
  id: 44005,
  name: 'QDay Aevum Testnet',
  nativeCurrency: {
    decimals: 18,
    name: 'tQDAY',
    symbol: 'tQDAY',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc-test.qday.info'],
    },
    public: {
      http: ['https://rpc-test.qday.info'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Aevum Explorer',
      url: 'https://explorer-test.qday.info',
    },
  },
  contracts: {
    // Official testnet tUSD8 stablecoin
    tUSD8: {
      address: '0x456569838f1d43009A91ebA4263147Afd7233483',
    },
  },
  testnet: true,
});
