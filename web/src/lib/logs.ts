import { parseAbiItem, type Address, type Hex } from 'viem';
import { publicClient, SHOP_BILL_PAY_ADDRESS } from './contracts';

export const BILL_PAID_EVENT = parseAbiItem(
  'event BillPaid(bytes32 indexed billId, address indexed merchant, address indexed payer, uint256 amount, uint64 paidAt, bytes32 intentHash)'
);

/** Aevum RPC caps eth_getLogs at 1,000 blocks per call. */
export const MAX_GETLOGS_SPAN = 1000n;
export const DEFAULT_CHUNK_SIZE = 900n;

export interface BillPaidLogEntry {
  billId: Hex;
  merchant: Address;
  payer: Address;
  amount: bigint;
  paidAt: bigint;
  intentHash: Hex;
  transactionHash: Hex;
  blockNumber: bigint;
}

export interface FetchChunkedOptions {
  merchant?: Address;
  fromBlock: bigint;
  toBlock: bigint;
  chunkSize?: bigint;
  contractAddress?: Address;
}

/**
 * Fetches BillPaid logs in <= 1,000-block slices so the Aevum RPC never rejects the range.
 */
export async function fetchChunkedBillPaidLogs({
  merchant,
  fromBlock,
  toBlock,
  chunkSize = DEFAULT_CHUNK_SIZE,
  contractAddress = SHOP_BILL_PAY_ADDRESS,
}: FetchChunkedOptions): Promise<BillPaidLogEntry[]> {
  if (toBlock < fromBlock) return [];
  let span = chunkSize;
  if (span <= 0n) span = 1n;
  if (span > MAX_GETLOGS_SPAN) span = MAX_GETLOGS_SPAN;

  const entries: BillPaidLogEntry[] = [];
  const merchantLc = merchant?.toLowerCase();

  for (let start = fromBlock; start <= toBlock; start += span) {
    const end = start + span - 1n > toBlock ? toBlock : start + span - 1n;
    const logs = await publicClient.getLogs({
      address: contractAddress,
      event: BILL_PAID_EVENT,
      args: merchant ? { merchant } : undefined,
      fromBlock: start,
      toBlock: end,
    });

    for (const log of logs) {
      const args = log.args as {
        billId?: Hex;
        merchant?: Address;
        payer?: Address;
        amount?: bigint;
        paidAt?: bigint | number;
        intentHash?: Hex;
      };
      if (!args?.billId || !args?.merchant || !args?.payer || args?.amount === undefined) continue;
      if (merchantLc && args.merchant.toLowerCase() !== merchantLc) continue;
      entries.push({
        billId: args.billId,
        merchant: args.merchant,
        payer: args.payer,
        amount: args.amount,
        paidAt: BigInt(args.paidAt ?? 0),
        intentHash: (args.intentHash ?? '0x') as Hex,
        transactionHash: (log.transactionHash ?? '0x') as Hex,
        blockNumber: log.blockNumber ?? 0n,
      });
    }
  }

  return entries;
}

export interface ZReportSummary {
  settledCount: number;
  grossVolume: bigint;
  uniquePayers: number;
  entries: BillPaidLogEntry[];
}

export function summarizeZReport(entries: BillPaidLogEntry[]): ZReportSummary {
  const payers = new Set<string>();
  let grossVolume = 0n;
  for (const entry of entries) {
    payers.add(entry.payer.toLowerCase());
    grossVolume += entry.amount;
  }
  return {
    settledCount: entries.length,
    grossVolume,
    uniquePayers: payers.size,
    entries: [...entries].sort((a, b) =>
      a.blockNumber === b.blockNumber ? 0 : a.blockNumber < b.blockNumber ? -1 : 1
    ),
  };
}

export function formatUnits6(raw: bigint): string {
  const whole = raw / 1_000_000n;
  const frac = (raw % 1_000_000n).toString().padStart(6, '0');
  return `${whole.toString()}.${frac}`;
}

/**
 * Builds a CSV suitable for spreadsheet reconciliation. Amounts are included both in
 * exact raw 6-decimal units and as a human-readable tUSD8 decimal string.
 */
export function buildZReportCsv(entries: BillPaidLogEntry[]): string {
  const header = [
    'paid_at_iso',
    'tx_hash',
    'block_number',
    'bill_id',
    'merchant',
    'payer',
    'amount_raw',
    'amount_tusd8',
    'intent_hash',
  ];
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = summarizeZReport(entries).entries.map((e) => {
    const iso = new Date(Number(e.paidAt) * 1000).toISOString();
    return [
      iso,
      e.transactionHash,
      e.blockNumber.toString(),
      e.billId,
      e.merchant,
      e.payer,
      e.amount.toString(),
      formatUnits6(e.amount),
      e.intentHash,
    ]
      .map((v) => escape(String(v)))
      .join(',');
  });
  return [header.join(','), ...rows].join('\n') + '\n';
}

export function zReportFileName(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `dukaan-z-report-${yyyy}-${mm}-${dd}.csv`;
}
