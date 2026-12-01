import React, { useState, useEffect } from 'react';
import { type Hex, keccak256, toBytes } from 'viem';
import { publicClient, TUSD8_ADDRESS } from '../lib/contracts';
import { IS_LOCAL_ANVIL, RPC_URL } from '../chains/aevum';
import { formatTUSD8 } from '../lib/bill';
import {
  Terminal,
  CheckCircle,
  ExternalLink,
  Copy,
  Check,
  Search,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

interface ReceiptScreenProps {
  lastTxHash?: Hex | null;
  lastTxSimulated?: boolean;
}

// Live, verified Aevum Testnet tUSD8 transaction (Block #4078710)
const LIVE_AEVUM_SAMPLE_TX: Hex =
  '0x2c246bfab077c82e479829ef317e2186663cb6bb4ab292ccfdae30b1276f98ce';

const BILL_PAID_TOPIC = keccak256(
  toBytes('BillPaid(bytes32,address,address,uint256,uint64,bytes32)')
).toLowerCase();
const TRANSFER_TOPIC = keccak256(
  toBytes('Transfer(address,address,uint256)')
).toLowerCase();

interface VerificationResult {
  status: 'idle' | 'loading' | 'bill_paid' | 'tusd8_transfer' | 'not_found' | 'reverted' | 'error';
  blockNumber?: string;
  gasUsed?: string;
  from?: string;
  to?: string;
  amount?: string;
  billId?: string;
  message?: string;
}

export const ReceiptScreen: React.FC<ReceiptScreenProps> = ({
  lastTxHash,
  lastTxSimulated = false,
}) => {
  const [txHashInput, setTxHashInput] = useState<string>(
    lastTxHash && !lastTxSimulated ? lastTxHash : LIVE_AEVUM_SAMPLE_TX
  );
  const [copied, setCopied] = useState<boolean>(false);
  const [verification, setVerification] = useState<VerificationResult>({ status: 'idle' });
  const [isFetchingLatest, setIsFetchingLatest] = useState<boolean>(false);

  const verifyCommand = IS_LOCAL_ANVIL
    ? `node verify/verify.mjs ${txHashInput.trim()} ${RPC_URL} ${TUSD8_ADDRESS}`
    : `node verify/verify.mjs ${txHashInput.trim()}`;

  const copyCommand = () => {
    navigator.clipboard.writeText(verifyCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runLiveVerification = async (hashToCheck: string) => {
    const cleanHash = hashToCheck.trim() as Hex;
    if (!cleanHash.startsWith('0x') || cleanHash.length !== 66) {
      setVerification({
        status: 'error',
        message: 'Enter a valid 66-character 0x transaction hash.',
      });
      return;
    }

    setVerification({ status: 'loading' });
    try {
      const receipt = await publicClient.getTransactionReceipt({ hash: cleanHash });
      if (receipt.status !== 'success') {
        setVerification({
          status: 'reverted',
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          message: 'Transaction reverted on QDay Aevum Testnet.',
        });
        return;
      }

      const billLog = receipt.logs.find(
        (l) => l.topics[0]?.toLowerCase() === BILL_PAID_TOPIC
      );
      if (billLog && billLog.topics.length >= 4) {
        const amountRaw = BigInt('0x' + billLog.data.replace('0x', '').slice(0, 64));
        setVerification({
          status: 'bill_paid',
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          billId: billLog.topics[1],
          to: '0x' + billLog.topics[2]!.slice(-40),
          from: '0x' + billLog.topics[3]!.slice(-40),
          amount: formatTUSD8(amountRaw),
          message: 'Valid Dukaan Pay BillPaid settlement verified on Aevum Testnet.',
        });
        return;
      }

      const transferLog = receipt.logs.find(
        (l) =>
          l.address.toLowerCase() === TUSD8_ADDRESS.toLowerCase() &&
          l.topics[0]?.toLowerCase() === TRANSFER_TOPIC &&
          l.topics.length >= 3
      );
      if (transferLog) {
        const amountRaw = BigInt(transferLog.data);
        setVerification({
          status: 'tusd8_transfer',
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          from: '0x' + transferLog.topics[1]!.slice(-40),
          to: '0x' + transferLog.topics[2]!.slice(-40),
          amount: formatTUSD8(amountRaw),
          message: 'Verified live tUSD8 ERC-20 transfer on QDay Aevum Testnet.',
        });
        return;
      }

      setVerification({
        status: 'tusd8_transfer',
        blockNumber: receipt.blockNumber.toString(),
        gasUsed: receipt.gasUsed.toString(),
        message: 'Confirmed on Aevum Testnet (no BillPaid or tUSD8 Transfer event in logs).',
      });
    } catch (err: any) {
      const msg = err?.shortMessage || err?.message || '';
      if (msg.includes('not be found') || msg.includes('TransactionReceiptNotFound')) {
        setVerification({
          status: 'not_found',
          message:
            'Transaction not found on QDay Aevum Testnet. (If this hash came from Demo Wallet simulation, it was not broadcast on-chain.)',
        });
      } else {
        setVerification({
          status: 'error',
          message: msg || 'Failed to query Aevum RPC.',
        });
      }
    }
  };

  const fetchLatestLiveTusd8Tx = async () => {
    setIsFetchingLatest(true);
    try {
      const latestBlock = await publicClient.getBlockNumber();
      // Strictly chunked to <= 900 blocks to respect Aevum's 1,000-block eth_getLogs limit
      const fromBlock = latestBlock > 900n ? latestBlock - 900n : 0n;
      const logs = await publicClient.getLogs({
        address: TUSD8_ADDRESS,
        fromBlock,
        toBlock: latestBlock,
      });
      if (logs.length > 0) {
        const latestTx = logs[logs.length - 1].transactionHash;
        setTxHashInput(latestTx);
        await runLiveVerification(latestTx);
      } else {
        setVerification({
          status: 'not_found',
          message: 'No tUSD8 transfers in the last 900 blocks. Try pasting a tx hash manually.',
        });
      }
    } catch (err: any) {
      setVerification({
        status: 'error',
        message: err?.shortMessage || 'Could not fetch recent tUSD8 logs from Aevum RPC.',
      });
    } finally {
      setIsFetchingLatest(false);
    }
  };

  useEffect(() => {
    if (lastTxHash && !lastTxSimulated) {
      setTxHashInput(lastTxHash);
      runLiveVerification(lastTxHash);
    } else if (IS_LOCAL_ANVIL) {
      fetchLatestLiveTusd8Tx();
    } else {
      runLiveVerification(txHashInput);
    }
  }, [lastTxHash, lastTxSimulated]);

  const isVerifiedOnChain =
    verification.status === 'bill_paid' || verification.status === 'tusd8_transfer';

  return (
    <div className="max-w-xl mx-auto my-6 bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl p-6 font-sans">
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#11181A15]">
        <Terminal className="w-5 h-5 text-[#12574A]" />
        <div>
          <h2 className="font-display font-bold text-lg text-[#11181A]">
            Serverless Proof & Verification
          </h2>
          <p className="font-mono text-xs text-[#576266]">
            Every receipt is independently verifiable using only public Aevum RPC
          </p>
        </div>
      </div>

      {lastTxHash && lastTxSimulated && (
        <div className="mt-4 p-3 bg-[#F2E2DF] border border-[#9A2A2444] rounded-xl text-xs font-mono text-[#9A2A24]">
          Note: Your last payment used Demo Mode (local simulation), so it is not on the Aevum Explorer. Below is a real live Aevum Testnet tUSD8 transaction you can inspect and verify right now.
        </div>
      )}

      <div className="my-5 space-y-4">
        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="font-mono text-xs uppercase tracking-wider text-[#576266]">
              Transaction Hash to Verify
            </label>
            <button
              type="button"
              onClick={fetchLatestLiveTusd8Tx}
              disabled={isFetchingLatest}
              className="font-mono text-[11px] text-[#12574A] hover:underline flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${isFetchingLatest ? 'animate-spin' : ''}`} />
              {isFetchingLatest ? 'Scanning blocks...' : 'Fetch Latest Live tUSD8 Tx'}
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={txHashInput}
              onChange={(e) => setTxHashInput(e.target.value)}
              className="flex-1 bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2.5 text-xs font-mono text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
            />
            <button
              type="button"
              onClick={() => runLiveVerification(txHashInput)}
              className="bg-[#12574A] hover:bg-[#0C3F35] text-white px-3.5 rounded-lg font-mono text-xs font-semibold flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" /> Verify
            </button>
          </div>
        </div>

        {/* Live RPC Verification Result Box */}
        {verification.status === 'loading' && (
          <div className="p-4 bg-[#EFEEE8] rounded-xl text-xs font-mono text-[#576266] flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#12574A]" />
            Querying https://rpc-test.qday.info ...
          </div>
        )}

        {isVerifiedOnChain && (
          <div className="p-4 bg-[#DBE7E1] border border-[#12574A44] rounded-xl text-xs font-mono text-[#0C3F35] space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-sm">
              <CheckCircle className="w-4 h-4 text-[#12574A]" />
              <span>{verification.message}</span>
            </div>
            <div className="grid grid-cols-2 gap-1 pt-2 text-[11px] text-[#2F3B3F]">
              <div><strong>Block:</strong> #{verification.blockNumber}</div>
              <div><strong>Gas Used:</strong> {verification.gasUsed}</div>
              {verification.amount && <div><strong>Amount:</strong> {verification.amount}</div>}
              {verification.from && <div className="truncate"><strong>From:</strong> {verification.from}</div>}
              {verification.to && <div className="truncate"><strong>To:</strong> {verification.to}</div>}
            </div>
          </div>
        )}

        {(verification.status === 'not_found' ||
          verification.status === 'reverted' ||
          verification.status === 'error') && (
          <div className="p-4 bg-[#F2E2DF] border border-[#9A2A2444] rounded-xl text-xs font-mono text-[#9A2A24] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{verification.message}</span>
          </div>
        )}

        <div className="p-4 bg-[#0F1618] text-[#D8E1DC] rounded-xl border border-black font-mono text-xs">
          <div className="flex justify-between items-center pb-2 border-b border-[#7C8F8833] text-[#7C8F88] text-[11px]">
            <span>ZERO-DEPENDENCY CLI COMMAND</span>
            <button
              onClick={copyCommand}
              className="flex items-center gap-1 hover:text-white transition"
            >
              {copied ? <Check className="w-3 h-3 text-[#8FCBAE]" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="mt-3 text-[#8FCBAE] select-all break-all">{verifyCommand}</p>
        </div>

        <div className="p-4 bg-[#EFEEE8] rounded-xl border border-[#11181A15] text-xs font-mono text-[#2F3B3F] space-y-1.5">
          <div className="font-bold text-sm text-[#11181A]">Three-Way Match Verification Model</div>
          <p className="text-[11px] leading-relaxed">
            1. <strong>Signed Intent:</strong> Re-derives merchant EIP-712 signer from typed digest.<br />
            2. <strong>On-Chain Event:</strong> Decodes <code>BillPaid(billId, merchant, payer, amount, paidAt, intentHash)</code>.<br />
            3. <strong>Balance Delta:</strong> Validates merchant balance increased by exact 6-decimal units.
          </p>
        </div>

        {IS_LOCAL_ANVIL ? (
          <div className="p-3 bg-[#EFEEE8] border border-[#11181A22] rounded-xl text-center text-xs font-mono text-[#576266]">
            Running against Local Anvil Chain (<code>{RPC_URL}</code>). Copy the CLI command above to verify independently in your terminal.
          </div>
        ) : (
          <a
            href={`https://explorer-test.qday.info/tx/${txHashInput.trim()}`}
            target="_blank"
            rel="noreferrer"
            className="w-full bg-[#11181A] hover:bg-[#2F3B3F] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition flex items-center justify-center gap-2 text-center"
          >
            View on Aevum Block Explorer <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};
