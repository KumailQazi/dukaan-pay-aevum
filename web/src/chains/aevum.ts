import { defineChain } from 'viem';

export const RPC_URL: string =
  import.meta.env.VITE_RPC_URL || 'https://rpc-test.qday.info';

export const TUSD8_CONTRACT_ADDRESS = (import.meta.env.VITE_TUSD8_ADDRESS ||
  '0x456569838f1d43009A91ebA4263147Afd7233483') as `0x${string}`;

export const IS_LOCAL_ANVIL: boolean =
  import.meta.env.VITE_LOCAL_MODE === 'true' ||
  RPC_URL.includes('127.0.0.1') ||
  RPC_URL.includes('localhost');

/**
 * QDay Aevum Chain Definition (supports both public Testnet and Local Anvil 44005)
 */
export const aevumTestnet = defineChain({
  id: 44005,
  name: IS_LOCAL_ANVIL ? 'Local Anvil (Aevum 44005)' : 'QDay Aevum Testnet',
  nativeCurrency: {
    decimals: 18,
    name: 'tQDAY',
    symbol: 'tQDAY',
  },
  rpcUrls: {
    default: {
      http: [RPC_URL],
    },
    public: {
      http: [RPC_URL],
    },
  },
  blockExplorers: {
    default: {
      name: 'Aevum Explorer',
      url: 'https://explorer-test.qday.info',
    },
  },
  contracts: {
    tUSD8: {
      address: TUSD8_CONTRACT_ADDRESS,
    },
  },
  testnet: true,
});
