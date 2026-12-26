import React, { useMemo, useState } from 'react';
import { type Address, isAddress } from 'viem';
import { publicClient, SHOP_BILL_PAY_ADDRESS, TUSD8_ADDRESS } from '../lib/contracts';
import {
  fetchChunkedBillPaidLogs,
  summarizeZReport,
  buildZReportCsv,
  zReportFileName,
  DEFAULT_CHUNK_SIZE,
  type ZReportSummary,
} from '../lib/logs';
import { formatTUSD8 } from '../lib/bill';
import { FileDown, RefreshCw, FileSpreadsheet } from 'lucide-react';

interface ZReportPanelProps {
  defaultMerchant?: Address;
}

interface ReportState {
  summary: ZReportSummary;
  fromBlock: bigint;
  toBlock: bigint;
  chunks: number;
  generatedAt: Date;
  merchant: Address;
}

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * Daily Z-Report (POS reconciliation): scans BillPaid logs in <= 900-block chunks
 * (Aevum RPC caps eth_getLogs at 1,000 blocks) and exports a CSV.
 */
export const ZReportPanel: React.FC<ZReportPanelProps> = ({ defaultMerchant }) => {
  const [merchant, setMerchant] = useState<string>(
    defaultMerchant && defaultMerchant !== ZERO_ADDRESS ? defaultMerchant : ''
  );
  const [windowBlocks, setWindowBlocks] = useState<string>('10000');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [report, setReport] = useState<ReportState | null>(null);

  const parsedMerchant = useMemo<Address | null>(
    () => (isAddress(merchant.trim()) ? (merchant.trim() as Address) : null),
    [merchant]
  );

  const generate = async () => {
    setError('');
    if (!parsedMerchant) {
      setError('Enter a valid merchant address (0x...).');
      return;
    }
    if (SHOP_BILL_PAY_ADDRESS === ZERO_ADDRESS) {
      setError('ShopBillPay contract address is not configured (VITE_SHOP_BILL_PAY_ADDRESS).');
      return;
    }
    const span = BigInt(Math.max(1, Math.min(2_000_000, Math.floor(Number(windowBlocks) || 0))));
    setIsLoading(true);
    try {
      const latest = await publicClient.getBlockNumber();
      const fromBlock = latest >= span ? latest - span + 1n : 0n;
      const entries = await fetchChunkedBillPaidLogs({
        merchant: parsedMerchant,
        fromBlock,
        toBlock: latest,
      });
      const chunks = Number((latest - fromBlock + 1n + DEFAULT_CHUNK_SIZE - 1n) / DEFAULT_CHUNK_SIZE);
      setReport({
        summary: summarizeZReport(entries),
        fromBlock,
        toBlock: latest,
        chunks,
        generatedAt: new Date(),
        merchant: parsedMerchant,
      });
    } catch (err: any) {
      console.error('Z-report fetch failed:', err);
      setError(err?.shortMessage || err?.message || 'Failed to fetch BillPaid logs.');
    } finally {
      setIsLoading(false);
    }
  };

  const exportCsv = () => {
    if (!report) return;
    const csv = buildZReportCsv(report.summary.entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zReportFileName(report.generatedAt);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      data-testid="zreport-panel"
      className="bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl p-6 font-sans"
    >
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#11181A15]">
        <FileSpreadsheet className="w-5 h-5 text-[#12574A]" />
        <div>
          <h2 className="font-display font-bold text-lg text-[#11181A]">
            Daily Z-Report (POS Reconciliation)
          </h2>
          <p className="font-mono text-xs text-[#576266]">
            Scans BillPaid logs in ≤ {DEFAULT_CHUNK_SIZE.toString()}-block chunks and exports CSV
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
        <div className="sm:col-span-2">
          <label className="block font-mono text-[11px] uppercase tracking-wider text-[#576266] mb-1">
            Merchant address
          </label>
          <input
            data-testid="zreport-merchant"
            type="text"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            placeholder="0x..."
            className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2 text-xs font-mono text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
          />
        </div>
        <div>
          <label className="block font-mono text-[11px] uppercase tracking-wider text-[#576266] mb-1">
            Lookback (blocks)
          </label>
          <input
            data-testid="zreport-window"
            type="number"
            min="1"
            max="2000000"
            value={windowBlocks}
            onChange={(e) => setWindowBlocks(e.target.value)}
            className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2 text-xs font-mono text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        <button
          type="button"
          data-testid="zreport-generate"
          onClick={generate}
          disabled={isLoading}
          className="flex-1 bg-[#12574A] hover:bg-[#0C3F35] disabled:opacity-50 text-white py-2.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Scanning...
            </>
          ) : (
            'Generate Z-Report'
          )}
        </button>
        <button
          type="button"
          data-testid="zreport-export"
          onClick={exportCsv}
          disabled={!report}
          className="bg-[#EFEEE8] hover:bg-[#E4E3DD] disabled:opacity-40 border border-[#11181A22] text-[#11181A] py-2.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition flex items-center justify-center gap-1.5"
        >
          <FileDown className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {error && (
        <p
          data-testid="zreport-error"
          className="mt-3 text-xs font-mono text-[#9A2A24] bg-[#F2E2DF] border border-[#9A2A2444] rounded-lg p-2.5"
        >
          {error}
        </p>
      )}

      {report && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-[#EFEEE8] rounded-xl p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#576266]">
                Settled Bills
              </div>
              <div data-testid="zreport-count" className="font-display font-bold text-xl text-[#11181A]">
                {report.summary.settledCount}
              </div>
            </div>
            <div className="bg-[#DBE7E1] rounded-xl p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#576266]">
                Gross Volume
              </div>
              <div data-testid="zreport-volume" className="font-display font-bold text-xl text-[#12574A]">
                {formatTUSD8(report.summary.grossVolume)}
              </div>
            </div>
            <div className="bg-[#EFEEE8] rounded-xl p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#576266]">
                Unique Payers
              </div>
              <div data-testid="zreport-payers" className="font-display font-bold text-xl text-[#11181A]">
                {report.summary.uniquePayers}
              </div>
            </div>
          </div>

          <p className="font-mono text-[10px] text-[#576266]">
            Blocks {report.fromBlock.toString()}–{report.toBlock.toString()} · {report.chunks} RPC
            chunk{report.chunks === 1 ? '' : 's'} · token {TUSD8_ADDRESS.slice(0, 10)}… · generated{' '}
            {report.generatedAt.toLocaleTimeString()}
          </p>

          {report.summary.entries.length > 0 ? (
            <div className="overflow-x-auto border border-[#11181A15] rounded-lg">
              <table className="w-full text-[11px] font-mono text-left">
                <thead className="bg-[#EFEEE8] text-[#576266] uppercase tracking-wider">
                  <tr>
                    <th className="px-2 py-1.5">Time</th>
                    <th className="px-2 py-1.5">Payer</th>
                    <th className="px-2 py-1.5">Amount</th>
                    <th className="px-2 py-1.5">Tx</th>
                  </tr>
                </thead>
                <tbody>
                  {report.summary.entries.map((e) => (
                    <tr key={`${e.transactionHash}-${e.billId}`} className="border-t border-[#11181A15]">
                      <td className="px-2 py-1.5">{new Date(Number(e.paidAt) * 1000).toLocaleString()}</td>
                      <td className="px-2 py-1.5">
                        {e.payer.slice(0, 6)}…{e.payer.slice(-4)}
                      </td>
                      <td className="px-2 py-1.5 text-[#12574A] font-semibold">{formatTUSD8(e.amount)}</td>
                      <td className="px-2 py-1.5">
                        {e.transactionHash.slice(0, 8)}…{e.transactionHash.slice(-6)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs font-mono text-[#576266] bg-[#EFEEE8] rounded-lg p-3 text-center">
              No settled bills for this merchant in the selected window.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
