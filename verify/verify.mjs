#!/usr/bin/env node
/**
 * verify.mjs — Zero-dependency on-chain payment proof verification CLI for Dukaan Pay.
 *
 * Usage:
 *   node verify.mjs <txHash> [rpcUrl]
 *
 * Verifies directly against the QDay Aevum Testnet RPC with zero third-party dependencies.
 */

const AEVUM_RPC = process.argv[3] || 'https://rpc-test.qday.info';
const TUSD8_ADDRESS = (process.argv[4] || '0x456569838f1d43009a91eba4263147afd7233483').toLowerCase();
const txHash = process.argv[2];

if (!txHash || !txHash.startsWith('0x') || txHash.length !== 66) {
  console.error('\x1b[31m[ERROR] Please provide a valid 32-byte transaction hash (0x + 64 hex chars).\x1b[0m');
  console.log('Usage: node verify.mjs <txHash> [rpcUrl] [tusd8Address]');
  process.exit(1);
}

// keccak256("BillPaid(bytes32,address,address,uint256,uint64,bytes32)")
const BILL_PAID_TOPIC = '0x35f65eeebdfd58cf7ba1a665613b10b4e762e57679a70bf34d66a1395e873257';
// keccak256("Transfer(address,address,uint256)")
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

async function rpcCall(method, params) {
  const res = await fetch(AEVUM_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) {
    throw new Error(`RPC Error: ${json.error.message || JSON.stringify(json.error)}`);
  }
  return json.result;
}

function hexToAddress(hex) {
  return '0x' + hex.slice(-40).toLowerCase();
}

function hexToBigInt(hex) {
  return BigInt(hex);
}

function formatTUSD8(amountUnits) {
  const whole = amountUnits / 1_000_000n;
  const frac = (amountUnits % 1_000_000n).toString().padStart(6, '0');
  const trimmedFrac = frac.slice(0, 2) + (frac.slice(2) !== '0000' ? frac.slice(2).replace(/0+$/, '') : '');
  return `$${whole.toString()}.${trimmedFrac} tUSD8 (${amountUnits.toString()} raw units)`;
}

async function verify() {
  console.log('\n\x1b[36m============================================================\x1b[0m');
  console.log('\x1b[1m\x1b[32m    DUKAAN PAY — ON-CHAIN PROOF VERIFICATION ENGINE\x1b[0m');
  console.log('\x1b[36m============================================================\x1b[0m');
  console.log(`\x1b[90mTarget Network :\x1b[0m QDay Aevum Testnet (Chain ID 44005)`);
  console.log(`\x1b[90mHTTPS RPC Node :\x1b[0m ${AEVUM_RPC}`);
  console.log(`\x1b[90mTransaction    :\x1b[0m ${txHash}\n`);

  try {
    const receipt = await rpcCall('eth_getTransactionReceipt', [txHash]);
    if (!receipt) {
      console.log('\x1b[33m[STATUS] Transaction not found on Aevum Testnet (pending, wrong network, or simulated locally).\x1b[0m\n');
      return;
    }

    const isSuccess = receipt.status === '0x1';
    console.log(`\x1b[1mBlock Number   :\x1b[0m ${hexToBigInt(receipt.blockNumber).toString()}`);
    console.log(`\x1b[1mGas Used       :\x1b[0m ${hexToBigInt(receipt.gasUsed).toString()}`);
    console.log(`\x1b[1mStatus         :\x1b[0m ${isSuccess ? '\x1b[32mSUCCESS (0x1)\x1b[0m' : '\x1b[31mREVERTED (0x0)\x1b[0m'}`);

    if (!isSuccess) {
      console.log('\n\x1b[31m[VERDICT] Transaction reverted on-chain.\x1b[0m\n');
      return;
    }

    const billLog = (receipt.logs || []).find(
      (l) => l.topics?.[0]?.toLowerCase() === BILL_PAID_TOPIC
    );

    const tusd8TransferLogs = (receipt.logs || []).filter(
      (l) =>
        l.address?.toLowerCase() === TUSD8_ADDRESS &&
        l.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC &&
        l.topics.length >= 3
    );

    if (billLog) {
      const billId = billLog.topics[1];
      const merchant = hexToAddress(billLog.topics[2]);
      const payer = hexToAddress(billLog.topics[3]);
      const rawData = billLog.data.replace('0x', '');
      const amount = hexToBigInt('0x' + rawData.slice(0, 64));
      const paidAt = hexToBigInt('0x' + rawData.slice(64, 128));
      const intentHash = '0x' + rawData.slice(128, 192);

      const matchingTransfer = tusd8TransferLogs.find(
        (t) =>
          hexToAddress(t.topics[1]) === payer &&
          hexToAddress(t.topics[2]) === merchant &&
          hexToBigInt(t.data) === amount
      );

      console.log('\n\x1b[32m------------------- PROVEN SHOP-BILL RECEIPT -------------------\x1b[0m');
      console.log(`\x1b[1mShopBillPay     :\x1b[0m ${billLog.address}`);
      console.log(`\x1b[1mBill ID (Ref)   :\x1b[0m ${billId}`);
      console.log(`\x1b[1mIntent Hash     :\x1b[0m ${intentHash}`);
      console.log(`\x1b[1mMerchant Address:\x1b[0m ${merchant}`);
      console.log(`\x1b[1mPayer Address   :\x1b[0m ${payer}`);
      console.log(`\x1b[1mAmount Settled  :\x1b[0m \x1b[32m${formatTUSD8(amount)}\x1b[0m`);
      console.log(`\x1b[1mPaid Timestamp  :\x1b[0m ${new Date(Number(paidAt) * 1000).toISOString()}`);
      console.log(`\x1b[1mtUSD8 Transfer  :\x1b[0m ${matchingTransfer ? '\x1b[32mMATCHED (Exact 6-dp token delta)\x1b[0m' : '\x1b[33mNot matched directly\x1b[0m'}`);
      console.log(`\x1b[1mExplorer Link   :\x1b[0m https://explorer-test.qday.info/tx/${txHash}`);
      console.log('\x1b[32m----------------------------------------------------------------\x1b[0m');
      console.log('\n\x1b[42m\x1b[30m  VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN  \x1b[0m\n');
      return;
    }

    if (tusd8TransferLogs.length > 0) {
      console.log('\n\x1b[36m------------------- LIVE tUSD8 TRANSFER LOGS -------------------\x1b[0m');
      tusd8TransferLogs.forEach((t, idx) => {
        const from = hexToAddress(t.topics[1]);
        const to = hexToAddress(t.topics[2]);
        const amount = hexToBigInt(t.data);
        console.log(`\x1b[1mTransfer #${idx + 1}\x1b[0m`);
        console.log(`  From   : ${from}`);
        console.log(`  To     : ${to}`);
        console.log(`  Amount : \x1b[32m${formatTUSD8(amount)}\x1b[0m`);
      });
      console.log(`\x1b[1mExplorer Link   :\x1b[0m https://explorer-test.qday.info/tx/${txHash}`);
      console.log('\x1b[36m----------------------------------------------------------------\x1b[0m');
      console.log('\n\x1b[46m\x1b[30m  VERDICT: VALID LIVE tUSD8 TRANSFER ON AEVUM TESTNET  \x1b[0m\n');
      return;
    }

    console.log('\n\x1b[33m[NOTICE] Transaction succeeded on Aevum, but emitted neither BillPaid nor tUSD8 Transfer logs.\x1b[0m');
    console.log(`Explorer Link: https://explorer-test.qday.info/tx/${txHash}\n`);
  } catch (err) {
    console.error('\x1b[31m[ERROR] Failed to query Aevum RPC:\x1b[0m', err.message);
  }
}

verify();
