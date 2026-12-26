#!/usr/bin/env node
/**
 * verify.mjs — Zero-dependency on-chain payment proof verification CLI for Dukaan Pay.
 *
 * Usage:
 *   node verify.mjs <txHash> [rpcUrl] [tusd8Address]
 *   node verify.mjs <txHash> [--rpc <url>] [--contract <ShopBillPay>] [--tusd8 <token>]
 *
 * Fail-closed verification against the QDay Aevum Testnet RPC with zero third-party
 * dependencies. Exit code 0 only when the receipt:
 *   1. exists and succeeded (status 0x1),
 *   2. contains a well-formed BillPaid log emitted by the allowlisted ShopBillPay contract, and
 *   3. contains an exact tUSD8 Transfer log from payer -> merchant for the settled amount.
 * Any other outcome (missing/invalid receipt, untrusted emitter, unmatched transfer, RPC error)
 * exits with code 1.
 */

import { pathToFileURL } from 'node:url';

export const DEFAULT_RPC = 'https://rpc-test.qday.info';
export const DEFAULT_SHOP_BILL_PAY = '0xb0da9c9a611e16ff10904c649ba6771277ca26a5';
export const DEFAULT_TUSD8 = '0x456569838f1d43009a91eba4263147afd7233483';

// keccak256("BillPaid(bytes32,address,address,uint256,uint64,bytes32)")
export const BILL_PAID_TOPIC = '0x35f65eeebdfd58cf7ba1a665613b10b4e762e57679a70bf34d66a1395e873257';
// keccak256("Transfer(address,address,uint256)")
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export function hexToAddress(hex) {
  return '0x' + hex.slice(-40).toLowerCase();
}

export function formatTUSD8(amountUnits) {
  const whole = amountUnits / 1_000_000n;
  const frac = (amountUnits % 1_000_000n).toString().padStart(6, '0');
  const trimmedFrac = frac.slice(0, 2) + (frac.slice(2) !== '0000' ? frac.slice(2).replace(/0+$/, '') : '');
  return `$${whole.toString()}.${trimmedFrac} tUSD8 (${amountUnits.toString()} raw units)`;
}

function isHexString(value) {
  return typeof value === 'string' && /^0x[0-9a-fA-F]*$/.test(value);
}

/**
 * Pure receipt analysis. Returns a structured verdict; never throws for bad receipt data.
 * @param {object|null} receipt
 * @param {{ contract: string, tusd8: string, txHash: string, rpcUrl: string }} opts
 */
export function analyzeReceipt(receipt, opts) {
  const contract = opts.contract.toLowerCase();
  const tusd8 = opts.tusd8.toLowerCase();
  const txHash = opts.txHash;
  const explorer = `https://explorer-test.qday.info/tx/${txHash}`;

  if (!receipt) {
    return {
      valid: false,
      code: 'TX_NOT_FOUND',
      message: 'Transaction not found on Aevum Testnet (pending, wrong network, or simulated locally).',
    };
  }

  if (receipt.status !== '0x1') {
    return {
      valid: false,
      code: 'TX_REVERTED',
      message: `Transaction status is ${receipt.status ?? 'missing'} (not 0x1).`,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      explorer,
    };
  }

  const logs = Array.isArray(receipt.logs) ? receipt.logs : [];

  // 1. BillPaid must come from the allowlisted ShopBillPay contract.
  const billLog = logs.find(
    (l) =>
      l?.address?.toLowerCase() === contract &&
      l?.topics?.[0]?.toLowerCase() === BILL_PAID_TOPIC
  );

  if (!billLog) {
    const untrusted = logs.some(
      (l) => l?.topics?.[0]?.toLowerCase() === BILL_PAID_TOPIC && l?.address?.toLowerCase() !== contract
    );
    return {
      valid: false,
      code: untrusted ? 'UNTRUSTED_EMITTER' : 'NO_BILL_PAID',
      message: untrusted
        ? `BillPaid was emitted by a contract other than the allowlisted ShopBillPay (${contract}).`
        : `No BillPaid log from allowlisted ShopBillPay (${contract}) found in this transaction.`,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      explorer,
    };
  }

  if (
    !Array.isArray(billLog.topics) ||
    billLog.topics.length < 4 ||
    !isHexString(billLog.data) ||
    billLog.data.length < 192 + 2
  ) {
    return {
      valid: false,
      code: 'MALFORMED_BILL_PAID',
      message: 'BillPaid log is malformed (expected 4 topics and 192 hex chars of data).',
      explorer,
    };
  }

  const billId = billLog.topics[1];
  const merchant = hexToAddress(billLog.topics[2]);
  const payer = hexToAddress(billLog.topics[3]);
  const rawData = billLog.data.slice(2);
  const amount = BigInt('0x' + rawData.slice(0, 64));
  const paidAt = BigInt('0x' + rawData.slice(64, 128));
  const intentHash = '0x' + rawData.slice(128, 192);

  // 2. Exact tUSD8 Transfer from payer to merchant for the settled amount.
  const tusd8TransferLogs = logs.filter(
    (l) =>
      l?.address?.toLowerCase() === tusd8 &&
      l?.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC &&
      Array.isArray(l.topics) &&
      l.topics.length >= 3 &&
      isHexString(l.data)
  );

  const matchingTransfer = tusd8TransferLogs.find((t) => {
    try {
      return (
        hexToAddress(t.topics[1]) === payer &&
        hexToAddress(t.topics[2]) === merchant &&
        BigInt(t.data) === amount &&
        amount > 0n
      );
    } catch {
      return false;
    }
  });

  const base = {
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed,
    contract: billLog.address,
    billId,
    intentHash,
    merchant,
    payer,
    amount,
    paidAt,
    explorer,
    transferMatched: Boolean(matchingTransfer),
  };

  if (!matchingTransfer) {
    return {
      ...base,
      valid: false,
      code: 'NO_MATCHING_TRANSFER',
      message:
        `Missing exact tUSD8 Transfer from payer ${payer} to merchant ${merchant} ` +
        `for ${formatTUSD8(amount)}. Receipt is NOT proven.`,
    };
  }

  return { ...base, valid: true, code: 'VALID', message: 'Exact BillPaid + tUSD8 Transfer match.' };
}

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--rpc' || arg === '--contract' || arg === '--tusd8') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      flags[arg.slice(2)] = value;
      i++;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

async function rpcCall(rpcUrl, method, params) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from RPC`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(`RPC Error: ${json.error.message || JSON.stringify(json.error)}`);
  }
  return json.result;
}

export async function runCli(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    console.error(`\x1b[31m[ERROR] ${err.message}\x1b[0m`);
    console.log('Usage: node verify.mjs <txHash> [rpcUrl] [tusd8Address] [--rpc url] [--contract addr] [--tusd8 addr]');
    return 1;
  }

  const { positionals, flags } = parsed;
  const txHash = positionals[0];
  const rpcUrl = flags.rpc || positionals[1] || DEFAULT_RPC;
  const tusd8 = flags.tusd8 || positionals[2] || DEFAULT_TUSD8;
  const contract = flags.contract || process.env.SHOP_BILL_PAY_ADDRESS || DEFAULT_SHOP_BILL_PAY;

  if (!txHash || !isHexString(txHash) || txHash.length !== 66) {
    console.error('\x1b[31m[ERROR] Please provide a valid 32-byte transaction hash (0x + 64 hex chars).\x1b[0m');
    console.log('Usage: node verify.mjs <txHash> [rpcUrl] [tusd8Address]');
    return 1;
  }
  if (!/^https?:\/\//.test(rpcUrl)) {
    console.error('\x1b[31m[ERROR] RPC URL must start with http:// or https://\x1b[0m');
    return 1;
  }
  if (!isHexString(contract) || contract.length !== 42 || !isHexString(tusd8) || tusd8.length !== 42) {
    console.error('\x1b[31m[ERROR] Contract and tUSD8 addresses must be 20-byte hex addresses.\x1b[0m');
    return 1;
  }

  console.log('\n\x1b[36m============================================================\x1b[0m');
  console.log('\x1b[1m\x1b[32m    DUKAAN PAY — ON-CHAIN PROOF VERIFICATION ENGINE\x1b[0m');
  console.log('\x1b[36m============================================================\x1b[0m');
  console.log(`\x1b[90mTarget Network :\x1b[0m QDay Aevum Testnet (Chain ID 44005)`);
  console.log(`\x1b[90mHTTPS RPC Node :\x1b[0m ${rpcUrl}`);
  console.log(`\x1b[90mTransaction    :\x1b[0m ${txHash}`);
  console.log(`\x1b[90mShopBillPay    :\x1b[0m ${contract.toLowerCase()}`);
  console.log(`\x1b[90mtUSD8 Token    :\x1b[0m ${tusd8.toLowerCase()}\n`);

  let receipt;
  try {
    receipt = await rpcCall(rpcUrl, 'eth_getTransactionReceipt', [txHash]);
  } catch (err) {
    console.error(`\x1b[31m[ERROR] Failed to query Aevum RPC: ${err.message}\x1b[0m`);
    console.log('\x1b[41m\x1b[30m  VERDICT: INVALID / UNPROVEN (RPC ERROR)  \x1b[0m\n');
    return 1;
  }

  const result = analyzeReceipt(receipt, {
    contract,
    tusd8,
    txHash,
    rpcUrl,
  });

  if (result.blockNumber !== undefined) {
    console.log(`\x1b[1mBlock Number   :\x1b[0m ${BigInt(result.blockNumber).toString()}`);
  }
  if (result.gasUsed !== undefined) {
    console.log(`\x1b[1mGas Used       :\x1b[0m ${BigInt(result.gasUsed).toString()}`);
  }
  console.log(`\x1b[1mStatus         :\x1b[0m ${receipt?.status === '0x1' ? '\x1b[32mSUCCESS (0x1)\x1b[0m' : '\x1b[31mFAILED (' + (receipt?.status ?? 'missing') + ')\x1b[0m'}`);

  if (!result.valid) {
    console.log(`\n\x1b[31m[${result.code}] ${result.message}\x1b[0m`);
    console.log(`\x1b[1mExplorer Link   :\x1b[0m ${result.explorer || `https://explorer-test.qday.info/tx/${txHash}`}`);
    console.log('\n\x1b[41m\x1b[30m  VERDICT: INVALID / UNPROVEN  \x1b[0m\n');
    return 1;
  }

  console.log('\n\x1b[32m------------------- PROVEN SHOP-BILL RECEIPT -------------------\x1b[0m');
  console.log(`\x1b[1mShopBillPay     :\x1b[0m ${result.contract}`);
  console.log(`\x1b[1mBill ID (Ref)   :\x1b[0m ${result.billId}`);
  console.log(`\x1b[1mIntent Hash     :\x1b[0m ${result.intentHash}`);
  console.log(`\x1b[1mMerchant Address:\x1b[0m ${result.merchant}`);
  console.log(`\x1b[1mPayer Address   :\x1b[0m ${result.payer}`);
  console.log(`\x1b[1mAmount Settled  :\x1b[0m \x1b[32m${formatTUSD8(result.amount)}\x1b[0m`);
  console.log(`\x1b[1mPaid Timestamp  :\x1b[0m ${new Date(Number(result.paidAt) * 1000).toISOString()}`);
  console.log(`\x1b[1mtUSD8 Transfer  :\x1b[0m \x1b[32mMATCHED (Exact 6-dp token delta)\x1b[0m`);
  console.log(`\x1b[1mExplorer Link   :\x1b[0m ${result.explorer}`);
  console.log('\x1b[32m----------------------------------------------------------------\x1b[0m');
  console.log('\n\x1b[42m\x1b[30m  VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN  \x1b[0m\n');
  return 0;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  runCli().then((code) => process.exit(code));
}
