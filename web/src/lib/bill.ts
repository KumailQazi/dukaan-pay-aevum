import { verifyTypedData, type Address, type Hex } from 'viem';

export interface BillStruct {
  merchant: Address;
  amount: bigint; // 6 decimals
  billId: Hex;
  issuedAt: bigint;
  deadline: bigint;
  nonce: bigint;
  memo: string;
}

export const EIP712_DOMAIN = {
  name: 'DukaanPay',
  version: '1',
  chainId: 44005,
  verifyingContract: '0x0000000000000000000000000000000000000000' as Address, // Replaced with deployed ShopBillPay address
} as const;

export const BILL_TYPES = {
  Bill: [
    { name: 'merchant', type: 'address' },
    { name: 'amount', type: 'uint256' },
    { name: 'billId', type: 'bytes32' },
    { name: 'issuedAt', type: 'uint64' },
    { name: 'deadline', type: 'uint64' },
    { name: 'nonce', type: 'uint256' },
    { name: 'memo', type: 'string' },
  ],
} as const;

/**
 * Format raw 6-decimal units to human-readable string (e.g. 12500000 -> "$12.50")
 */
export function formatTUSD8(rawAmount: bigint): string {
  const isNegative = rawAmount < 0n;
  const abs = isNegative ? -rawAmount : rawAmount;
  const whole = abs / 1_000_000n;
  const fraction = abs % 1_000_000n;
  const fracStr = fraction.toString().padStart(6, '0').slice(0, 2);
  return `${isNegative ? '-' : ''}$${whole.toString()}.${fracStr}`;
}

/**
 * Parse input string to 6-decimal bigint (e.g. "12.50" -> 12500000n)
 */
export function parseTUSD8(valStr: string): bigint {
  const clean = valStr.replace('$', '').trim();
  const parts = clean.split('.');
  const whole = BigInt(parts[0] || '0');
  let fractionStr = (parts[1] || '').padEnd(6, '0').slice(0, 6);
  const fraction = BigInt(fractionStr);
  return whole * 1_000_000n + fraction;
}

/**
 * Verify bill signature client-side before wallet prompt (Immediate Tamper Refusal)
 */
export async function verifyBillLocally(
  verifyingContract: Address,
  bill: BillStruct,
  signature: Hex
): Promise<boolean> {
  try {
    const domain = {
      ...EIP712_DOMAIN,
      verifyingContract,
    };
    const valid = await verifyTypedData({
      address: bill.merchant,
      domain,
      types: BILL_TYPES,
      primaryType: 'Bill',
      message: bill,
      signature,
    });
    return valid;
  } catch (err) {
    console.error('Local bill signature verification failed:', err);
    return false;
  }
}
