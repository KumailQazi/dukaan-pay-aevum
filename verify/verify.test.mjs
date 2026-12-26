// Offline unit + CLI tests for verify.mjs (node --test verify/verify.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  analyzeReceipt,
  BILL_PAID_TOPIC,
  TRANSFER_TOPIC,
  DEFAULT_SHOP_BILL_PAY,
  DEFAULT_TUSD8,
} from './verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, 'verify.mjs');

const CONTRACT = DEFAULT_SHOP_BILL_PAY.toLowerCase();
const TUSD8 = DEFAULT_TUSD8.toLowerCase();
const BILL_ID = '0x' + '11'.repeat(32);
const INTENT = '0x' + '22'.repeat(32);
const PAYER = '0x' + 'aa'.repeat(20);
const MERCHANT = '0x' + 'bb'.repeat(20);
const AMOUNT = 2_000_000n;

const padAddr = (addr) => '0x' + addr.slice(2).padStart(64, '0');
const padUint = (n) => '0x' + BigInt(n).toString(16).padStart(64, '0');

function billPaidLog({ emitter = CONTRACT, amount = AMOUNT, data } = {}) {
  return {
    address: emitter,
    topics: [BILL_PAID_TOPIC, BILL_ID, padAddr(MERCHANT), padAddr(PAYER)],
    data:
      data ??
      '0x' +
      padUint(amount).slice(2) +
      padUint(1766700000).slice(2) +
      INTENT.slice(2),
  };
}

function transferLog({ emitter = TUSD8, from = PAYER, to = MERCHANT, value = AMOUNT } = {}) {
  return {
    address: emitter,
    topics: [TRANSFER_TOPIC, padAddr(from), padAddr(to)],
    data: padUint(value),
  };
}

function receipt(logs, status = '0x1') {
  return { status, blockNumber: '0x3fd6c6', gasUsed: '0x12345', logs };
}

const OPTS = { contract: CONTRACT, tusd8: TUSD8, txHash: '0x' + 'ab'.repeat(32), rpcUrl: 'http://127.0.0.1:1' };

test('valid: exact BillPaid + matching tUSD8 Transfer', () => {
  const r = analyzeReceipt(receipt([billPaidLog(), transferLog()]), OPTS);
  assert.equal(r.valid, true);
  assert.equal(r.code, 'VALID');
  assert.equal(r.amount, AMOUNT);
  assert.equal(r.payer, PAYER);
  assert.equal(r.merchant, MERCHANT);
  assert.equal(r.transferMatched, true);
});

test('invalid: matching transfer missing', () => {
  const r = analyzeReceipt(receipt([billPaidLog()]), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'NO_MATCHING_TRANSFER');
});

test('invalid: transfer amount differs', () => {
  const r = analyzeReceipt(receipt([billPaidLog(), transferLog({ value: 1_000_000n })]), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'NO_MATCHING_TRANSFER');
});

test('invalid: transfer to wrong recipient', () => {
  const r = analyzeReceipt(
    receipt([billPaidLog(), transferLog({ to: '0x' + 'cc'.repeat(20) })]),
    OPTS
  );
  assert.equal(r.valid, false);
  assert.equal(r.code, 'NO_MATCHING_TRANSFER');
});

test('invalid: transfer emitted by non-tUSD8 token', () => {
  const r = analyzeReceipt(
    receipt([billPaidLog(), transferLog({ emitter: '0x' + 'dd'.repeat(20) })]),
    OPTS
  );
  assert.equal(r.valid, false);
  assert.equal(r.code, 'NO_MATCHING_TRANSFER');
});

test('invalid: BillPaid from untrusted emitter', () => {
  const r = analyzeReceipt(
    receipt([billPaidLog({ emitter: '0x' + 'de'.repeat(20) }), transferLog()]),
    OPTS
  );
  assert.equal(r.valid, false);
  assert.equal(r.code, 'UNTRUSTED_EMITTER');
});

test('invalid: malformed BillPaid data', () => {
  const r = analyzeReceipt(receipt([billPaidLog({ data: '0x1234' }), transferLog()]), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'MALFORMED_BILL_PAID');
});

test('invalid: missing topics', () => {
  const bad = { address: CONTRACT, topics: [BILL_PAID_TOPIC, BILL_ID], data: '0x' + '00'.repeat(96) };
  const r = analyzeReceipt(receipt([bad, transferLog()]), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'MALFORMED_BILL_PAID');
});

test('invalid: reverted transaction', () => {
  const r = analyzeReceipt(receipt([billPaidLog(), transferLog()], '0x0'), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'TX_REVERTED');
});

test('invalid: missing receipt', () => {
  const r = analyzeReceipt(null, OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'TX_NOT_FOUND');
});

test('invalid: only unrelated transfer log', () => {
  const r = analyzeReceipt(receipt([transferLog({ value: 5n })]), OPTS);
  assert.equal(r.valid, false);
  assert.equal(r.code, 'NO_BILL_PAID');
});

// --- CLI exit code tests against a local mock JSON-RPC server ---
function runCli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { timeout: 15000 }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

test('CLI exits 0 on valid receipt and 1 on untrusted contract / RPC error', async (t) => {
  let mode = 'valid';
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (mode === 'rpc-error') {
        res.writeHead(500).end('boom');
        return;
      }
      const payload = JSON.parse(body);
      let result = null;
      if (mode === 'valid' || mode === 'untrusted') {
        result = receipt([billPaidLog(), transferLog()]);
      } else if (mode === 'no-transfer') {
        result = receipt([billPaidLog()]);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  const txHash = '0x' + 'ab'.repeat(32);

  mode = 'valid';
  let r = await runCli([txHash, '--rpc', url]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /VERDICT: VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN/);

  mode = 'untrusted';
  r = await runCli([txHash, '--rpc', url, '--contract', '0x' + '00'.repeat(18) + 'dead']);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /UNTRUSTED_EMITTER/);
  assert.doesNotMatch(r.stdout, /VERDICT: VALID/);

  mode = 'no-transfer';
  r = await runCli([txHash, '--rpc', url]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /NO_MATCHING_TRANSFER/);

  mode = 'missing';
  r = await runCli([txHash, '--rpc', url]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /TX_NOT_FOUND/);

  mode = 'rpc-error';
  r = await runCli([txHash, '--rpc', url]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /INVALID \/ UNPROVEN/);

  // Bad args also exit 1
  r = await runCli(['not-a-hash']);
  assert.equal(r.code, 1);
});
