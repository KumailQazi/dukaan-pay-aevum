import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const SHOP_BILL_PAY = '0xb0da9c9a611e16ff10904c649ba6771277ca26a5';
const BILL_PAID_TOPIC = '0x35f65eeebdfd58cf7ba1a665613b10b4e762e57679a70bf34d66a1395e873257';
const MERCHANT = '0x1111111111111111111111111111111111111111';
const OTHER_MERCHANT = '0x2222222222222222222222222222222222222222';
const PAYER_A = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAYER_B = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

const padAddr = (addr: string) => '0x' + addr.slice(2).padStart(64, '0').toLowerCase();
const padUint = (n: bigint | number) => '0x' + BigInt(n).toString(16).padStart(64, '0');

interface MockLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: string;
  transactionHash: string;
  transactionIndex: string;
  blockHash: string;
  logIndex: string;
  removed: boolean;
}

function makeBillPaidLog(opts: {
  merchant?: string;
  payer: string;
  amount: bigint;
  blockNumber: number;
  index: number;
  paidAt?: number;
}): MockLog {
  const merchant = opts.merchant ?? MERCHANT;
  const billId = '0x' + opts.index.toString(16).padStart(64, '0');
  const intentHash = '0x' + ('ab' + opts.index.toString(16)).padStart(64, '0');
  const txHash = '0x' + ('cd' + opts.index.toString(16)).padStart(64, '0');
  const blockHash = '0x' + 'ef'.repeat(32);
  return {
    address: SHOP_BILL_PAY,
    topics: [BILL_PAID_TOPIC, billId, padAddr(merchant), padAddr(opts.payer)],
    data: padUint(opts.amount) + padUint(opts.paidAt ?? 1766700000 + opts.index).slice(2) + intentHash.slice(2),
    blockNumber: '0x' + opts.blockNumber.toString(16),
    transactionHash: txHash,
    transactionIndex: '0x0',
    blockHash,
    logIndex: '0x' + opts.index.toString(16),
    removed: false,
  };
}

interface RpcMockOptions {
  logs?: MockLog[];
  blockNumber?: bigint;
  onGetLogs?: (fromBlock: bigint, toBlock: bigint, filter: any) => void;
}

/**
 * Intercepts all JSON-RPC traffic to Aevum so E2E tests never touch the real network.
 */
async function mockAevumRpc(page: Page, opts: RpcMockOptions = {}) {
  const logs = opts.logs ?? [];
  const blockNumber = opts.blockNumber ?? 8192n;

  await page.route('https://rpc-test.qday.info/**', async (route) => {
    const postData = route.request().postData() || '{}';
    let body: any;
    try {
      body = JSON.parse(postData);
    } catch {
      await route.fulfill({ status: 400, body: 'bad json' });
      return;
    }
    const batch = Array.isArray(body) ? body : [body];
    const responses = batch.map((item: any) => {
      const { id, method, params } = item;
      let result: any = null;
      switch (method) {
        case 'eth_chainId':
          result = '0xabe5';
          break;
        case 'eth_blockNumber':
          result = '0x' + blockNumber.toString(16);
          break;
        case 'eth_getLogs': {
          const filter = params?.[0] || {};
          let fromBlock: bigint;
          let toBlock: bigint;
          try {
            fromBlock = filter.fromBlock === 'latest' ? blockNumber : BigInt(filter.fromBlock);
            toBlock = filter.toBlock === 'latest' ? blockNumber : BigInt(filter.toBlock);
          } catch {
            fromBlock = 0n;
            toBlock = blockNumber;
          }
          opts.onGetLogs?.(fromBlock, toBlock, filter);
          const merchantTopic = filter.topics?.[2]?.toLowerCase?.();
          const addressFilter = filter.address?.toLowerCase?.();
          result = logs.filter((log) => {
            const bn = BigInt(log.blockNumber);
            if (bn < fromBlock || bn > toBlock) return false;
            if (addressFilter && log.address.toLowerCase() !== addressFilter) return false;
            if (filter.topics?.[0] && log.topics[0].toLowerCase() !== String(filter.topics[0]).toLowerCase()) return false;
            if (merchantTopic && log.topics[2].toLowerCase() !== merchantTopic) return false;
            return true;
          });
          break;
        }
        default:
          // eth_call (registry lookups) intentionally yields no data in these tests.
          result = null;
      }
      return { jsonrpc: '2.0', id, result };
    });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(Array.isArray(body) ? responses : responses[0]),
    });
  });
}

test.describe('Dukaan Pay POS checkout', () => {
  test('Demo Mode: POS -> Pay -> Status: Paid + 3-way reconciliation', async ({ page }) => {
    await mockAevumRpc(page);
    await page.goto('/');

    await expect(page.getByTestId('mode-banner')).toHaveAttribute('data-app-mode', 'demo');

    // Shop POS: create a signed bill with the ephemeral demo signer.
    await page.getByRole('button', { name: 'Shop POS' }).click();
    await page.getByRole('button', { name: /Quick Demo Sign/ }).click();
    await expect(page.getByText('One-Time QR Bill Signed')).toBeVisible();
    await page.getByRole('button', { name: /Open Customer Pay Screen/ }).click();

    // Customer Pay: Confirmation of Payee + Demo wallet.
    await expect(page.getByRole('heading', { name: "Mary's Chai & Groceries" })).toBeVisible();
    await expect(page.getByTestId('trust-badge')).toBeVisible();
    await page.getByRole('button', { name: 'Use Demo Wallet (Instant Test Mode)' }).click();
    await page.getByRole('button', { name: /Pay \$2\.00 in tUSD8/ }).click();

    // Simulated settlement completes with the three-way match receipt.
    await expect(page.getByText('Status: Paid')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Payment Confirmed')).toBeVisible();
    await expect(page.getByText('3-Way Reconciliation Matched')).toBeVisible();
    await expect(page.getByText('Signed Intent = On-Chain BillPaid Event = Balance Delta')).toBeVisible();
  });

  test('Edge cases: tampered amount, wrong network, wallet cancel', async ({ page }) => {
    await mockAevumRpc(page);
    await page.goto('/');

    await page.getByRole('button', { name: 'Use Demo Wallet (Instant Test Mode)' }).click();

    // 1. Tamper amount -> BadSignature block before any transaction is sent.
    await page.getByRole('button', { name: '1. Tamper Amount ($1.00)' }).click();
    await expect(page.getByRole('button', { name: /Pay \$1\.00 in tUSD8/ })).toBeVisible();
    await page.getByRole('button', { name: /Pay \$1\.00 in tUSD8/ }).click();
    await expect(page.getByText('Payment Blocked / Reverted')).toBeVisible();
    await expect(page.getByText(/BadSignature: Cryptographic Tamper Detected/)).toBeVisible();

    // Reset to a valid fresh bill.
    await page.getByRole('button', { name: 'Load Fresh Signed Bill' }).click();
    await expect(page.getByRole('button', { name: /Pay \$2\.00 in tUSD8/ })).toBeVisible();

    // 2. Wrong network state.
    await page.getByRole('button', { name: '2. Wrong Network' }).click();
    await expect(page.getByText('Wrong Network Detected')).toBeVisible();
    await page.getByRole('button', { name: 'Switch to Chain 44005' }).click();
    await expect(page.getByRole('button', { name: /Pay \$2\.00 in tUSD8/ })).toBeVisible();

    // 3. Cancelled in wallet.
    await page.getByRole('button', { name: '3. Cancel in Wallet' }).click();
    await expect(page.getByText('Payment Cancelled')).toBeVisible();
    await page.getByRole('button', { name: 'Review Bill Again' }).click();
    await expect(page.getByRole('button', { name: /Pay \$2\.00 in tUSD8/ })).toBeVisible();
  });

  test('Deep link: ?pay= hydrates a signed bill from the QR payload', async ({ page }) => {
    await mockAevumRpc(page);
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      bill: {
        merchant: MERCHANT,
        amount: '2000000',
        billId: '0x' + 'ab'.repeat(32),
        issuedAt: String(now),
        deadline: String(now + 3600),
        nonce: '42',
        memo: 'Masala Chai & Samosa',
      },
      sig: '0x' + '00'.repeat(65),
      shopName: 'Demo Chai Corner',
    };
    await page.goto(`/?pay=${encodeURIComponent(JSON.stringify(payload))}`);

    await expect(page.getByRole('heading', { name: 'Demo Chai Corner' })).toBeVisible();
    await expect(page.getByText('Masala Chai & Samosa')).toBeVisible();
    await expect(page.getByText('$2.00', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('0x1111111111111111111111111111111111111111')).toBeVisible();
  });

  test('Z-Report: chunked eth_getLogs (<= 900 blocks) + summary + CSV export', async ({ page }) => {
    const logs: MockLog[] = [
      makeBillPaidLog({ payer: PAYER_A, amount: 2_000_000n, blockNumber: 100, index: 1 }),
      makeBillPaidLog({ payer: PAYER_B, amount: 3_500_000n, blockNumber: 2000, index: 2 }),
      makeBillPaidLog({ payer: PAYER_A, amount: 1_250_000n, blockNumber: 8000, index: 3 }),
      // Different merchant: must be excluded from the report.
      makeBillPaidLog({ merchant: OTHER_MERCHANT, payer: PAYER_B, amount: 9_000_000n, blockNumber: 5000, index: 4 }),
    ];
    const ranges: Array<{ from: bigint; to: bigint }> = [];
    await mockAevumRpc(page, {
      logs,
      blockNumber: 8192n,
      onGetLogs: (from, to) => {
        ranges.push({ from, to });
      },
    });

    await page.goto('/?tab=merchant');
    await page.getByTestId('zreport-merchant').fill(MERCHANT);
    await page.getByTestId('zreport-generate').click();

    await expect(page.getByTestId('zreport-count')).toHaveText('3');
    await expect(page.getByTestId('zreport-volume')).toHaveText('$6.75');
    await expect(page.getByTestId('zreport-payers')).toHaveText('2');

    // Every eth_getLogs request must span at most 900 blocks (and never exceed 1,000).
    expect(ranges.length).toBeGreaterThan(0);
    for (const r of ranges) {
      const span = r.to - r.from + 1n;
      expect(span).toBeLessThanOrEqual(900n);
      expect(span).toBeGreaterThan(0n);
    }
    const covered = ranges.reduce((acc, r) => acc + (r.to - r.from + 1n), 0n);
    expect(covered).toBe(8193n);

    // Export CSV and verify filename + content.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('zreport-export').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^dukaan-z-report-\d{4}-\d{2}-\d{2}\.csv$/);
    const filePath = await download.path();
    const csv = readFileSync(filePath!, 'utf-8');
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe(
      'paid_at_iso,tx_hash,block_number,bill_id,merchant,payer,amount_raw,amount_tusd8,intent_hash'
    );
    expect(lines.length).toBe(4); // header + 3 merchants' bills for this merchant
    expect(csv).toContain('"2000000","2.000000"');
    expect(csv).toContain('"3500000","3.500000"');
    expect(csv).toContain('"1250000","1.250000"');
    expect(csv).not.toContain('"9000000"');
  });
});
