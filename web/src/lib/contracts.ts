import { type Address, createPublicClient, http } from 'viem';
import { aevumTestnet } from '../chains/aevum';

export const TUSD8_ADDRESS: Address = '0x456569838f1d43009A91ebA4263147Afd7233483';

// Can be loaded from env or default
export const SHOP_BILL_PAY_ADDRESS: Address =
  (import.meta.env.VITE_SHOP_BILL_PAY_ADDRESS as Address) ||
  '0x0000000000000000000000000000000000000000';

export const MERCHANT_REGISTRY_ADDRESS: Address =
  (import.meta.env.VITE_MERCHANT_REGISTRY_ADDRESS as Address) ||
  '0x0000000000000000000000000000000000000000';

export const publicClient = createPublicClient({
  chain: aevumTestnet,
  transport: http('https://rpc-test.qday.info'),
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
