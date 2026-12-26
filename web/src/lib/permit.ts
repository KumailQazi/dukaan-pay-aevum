import { parseSignature, type Address, type Hex } from 'viem';
import { TUSD8_ADDRESS } from './contracts';

/**
 * EIP-712 domain for the live QDay Aevum tUSD8 token's EIP-2612 permit
 * (name = "tUSD8", version = "2", chainId = 44005).
 */
export const TUSD8_PERMIT_DOMAIN = {
  name: 'tUSD8',
  version: '2',
  chainId: 44005,
  verifyingContract: TUSD8_ADDRESS,
} as const;

export const PERMIT_TYPES = {
  Permit: [
    { name: 'owner', type: 'address' },
    { name: 'spender', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
  ],
} as const;

export interface PermitMessage {
  owner: Address;
  spender: Address;
  value: bigint;
  nonce: bigint;
  deadline: bigint;
}

export interface PermitSignature {
  v: number;
  r: Hex;
  s: Hex;
  deadline: bigint;
}

type SignTypedDataFn = (args: {
  account: Address;
  domain: typeof TUSD8_PERMIT_DOMAIN;
  types: typeof PERMIT_TYPES;
  primaryType: 'Permit';
  message: PermitMessage;
}) => Promise<Hex>;

/**
 * Signs an EIP-2612 permit for tUSD8 and splits the 65-byte signature into (v, r, s).
 */
export async function signTusd8Permit(
  signTypedData: SignTypedDataFn,
  message: PermitMessage
): Promise<PermitSignature> {
  const signature = await signTypedData({
    account: message.owner,
    domain: TUSD8_PERMIT_DOMAIN,
    types: PERMIT_TYPES,
    primaryType: 'Permit',
    message,
  });
  const parsed = parseSignature(signature);
  const v = parsed.v !== undefined ? Number(parsed.v) : 27 + Number(parsed.yParity ?? 0);
  return {
    v,
    r: parsed.r,
    s: parsed.s,
    deadline: message.deadline,
  };
}

/**
 * Default permit deadline: 30 minutes from now, capped at the bill's own deadline.
 */
export function defaultPermitDeadline(billDeadline: bigint, nowSeconds: bigint): bigint {
  const candidate = nowSeconds + 30n * 60n;
  return candidate < billDeadline ? candidate : billDeadline;
}
