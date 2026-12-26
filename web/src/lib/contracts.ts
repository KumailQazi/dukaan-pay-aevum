import { type Address, createPublicClient, http } from 'viem';
import { aevumTestnet, RPC_URL, TUSD8_CONTRACT_ADDRESS } from '../chains/aevum';

export const TUSD8_ADDRESS: Address = TUSD8_CONTRACT_ADDRESS;

export const SHOP_BILL_PAY_ADDRESS: Address =
  (import.meta.env.VITE_SHOP_BILL_PAY_ADDRESS as Address) ||
  '0x0000000000000000000000000000000000000000';

export const MERCHANT_REGISTRY_ADDRESS: Address =
  (import.meta.env.VITE_MERCHANT_REGISTRY_ADDRESS as Address) ||
  '0x0000000000000000000000000000000000000000';

export const publicClient = createPublicClient({
  chain: aevumTestnet,
  transport: http(RPC_URL),
});

export const ERC20_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'allowance',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'approve',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'decimals',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'nonces',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
] as const;

export const MERCHANT_REGISTRY_ABI = [
  {
    type: 'function',
    name: 'getMerchant',
    inputs: [{ name: 'merchant', type: 'address' }],
    outputs: [
      {
        components: [
          { name: 'name', type: 'string' },
          { name: 'location', type: 'string' },
          { name: 'category', type: 'string' },
          { name: 'isRegistered', type: 'bool' },
          { name: 'registeredAt', type: 'uint256' },
          { name: 'isVerified', type: 'bool' },
        ],
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isRegistered',
    inputs: [{ name: 'merchant', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isVerified',
    inputs: [{ name: 'merchant', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'registerMerchant',
    inputs: [
      { name: 'name', type: 'string' },
      { name: 'location', type: 'string' },
      { name: 'category', type: 'string' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
] as const;

export const SHOP_BILL_PAY_ABI = [
  {
    type: 'function',
    name: 'pay',
    inputs: [
      {
        components: [
          { name: 'merchant', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'billId', type: 'bytes32' },
          { name: 'issuedAt', type: 'uint64' },
          { name: 'deadline', type: 'uint64' },
          { name: 'nonce', type: 'uint256' },
          { name: 'memo', type: 'string' },
        ],
        name: 'bill',
        type: 'tuple',
      },
      { name: 'merchantSig', type: 'bytes' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'payWithPermit',
    inputs: [
      {
        components: [
          { name: 'merchant', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'billId', type: 'bytes32' },
          { name: 'issuedAt', type: 'uint64' },
          { name: 'deadline', type: 'uint64' },
          { name: 'nonce', type: 'uint256' },
          { name: 'memo', type: 'string' },
        ],
        name: 'bill',
        type: 'tuple',
      },
      { name: 'merchantSig', type: 'bytes' },
      { name: 'permitDeadline', type: 'uint256' },
      { name: 'v', type: 'uint8' },
      { name: 'r', type: 'bytes32' },
      { name: 's', type: 'bytes32' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'isIntentSettled',
    inputs: [{ name: '', type: 'bytes32' }],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isNonceUsed',
    inputs: [
      { name: '', type: 'address' },
      { name: '', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'hashBill',
    inputs: [
      {
        components: [
          { name: 'merchant', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'billId', type: 'bytes32' },
          { name: 'issuedAt', type: 'uint64' },
          { name: 'deadline', type: 'uint64' },
          { name: 'nonce', type: 'uint256' },
          { name: 'memo', type: 'string' },
        ],
        name: 'bill',
        type: 'tuple',
      },
    ],
    outputs: [{ name: '', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    name: 'BillPaid',
    inputs: [
      { name: 'billId', type: 'bytes32', indexed: true },
      { name: 'merchant', type: 'address', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'paidAt', type: 'uint64', indexed: false },
      { name: 'intentHash', type: 'bytes32', indexed: false },
    ],
  },
] as const;

/**
 * Legacy v1 MerchantRegistry tuple (no isVerified field). Used as a safe fallback
 * when the configured registry address still points at the immutable v1 deployment.
 */
export const LEGACY_MERCHANT_REGISTRY_ABI = [
  {
    type: 'function',
    name: 'getMerchant',
    inputs: [{ name: 'merchant', type: 'address' }],
    outputs: [
      {
        components: [
          { name: 'name', type: 'string' },
          { name: 'location', type: 'string' },
          { name: 'category', type: 'string' },
          { name: 'isRegistered', type: 'bool' },
          { name: 'registeredAt', type: 'uint256' },
        ],
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
  },
] as const;

export interface MerchantProfile {
  name: string;
  location: string;
  category: string;
  isRegistered: boolean;
  registeredAt: bigint;
  isVerified: boolean;
  legacy: boolean;
}

/**
 * Reads a merchant profile from MerchantRegistry, supporting both the v2 tuple
 * (with isVerified) and legacy v1 deployments (isVerified defaults to false).
 */
export async function fetchMerchantProfile(merchant: Address): Promise<MerchantProfile | null> {
  if (MERCHANT_REGISTRY_ADDRESS === '0x0000000000000000000000000000000000000000') return null;
  try {
    const info = (await publicClient.readContract({
      address: MERCHANT_REGISTRY_ADDRESS,
      abi: MERCHANT_REGISTRY_ABI,
      functionName: 'getMerchant',
      args: [merchant],
    })) as {
      name: string;
      location: string;
      category: string;
      isRegistered: boolean;
      registeredAt: bigint;
      isVerified: boolean;
    };
    return { ...info, isVerified: Boolean(info.isVerified), legacy: false };
  } catch {
    // Fall back to the legacy v1 tuple layout.
  }
  try {
    const legacyInfo = (await publicClient.readContract({
      address: MERCHANT_REGISTRY_ADDRESS,
      abi: LEGACY_MERCHANT_REGISTRY_ABI,
      functionName: 'getMerchant',
      args: [merchant],
    })) as {
      name: string;
      location: string;
      category: string;
      isRegistered: boolean;
      registeredAt: bigint;
    };
    return { ...legacyInfo, isVerified: false, legacy: true };
  } catch (err) {
    console.warn('Could not read MerchantRegistry:', err);
    return null;
  }
}
