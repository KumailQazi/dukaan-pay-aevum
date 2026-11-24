import React, { useState } from 'react';
import { type Hex } from 'viem';
import { Terminal, CheckCircle, ExternalLink, Copy, Check } from 'lucide-react';

export const ReceiptScreen: React.FC = () => {
  const [sampleTxHash, setSampleTxHash] = useState<string>(
    '0x4a7e91f1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789a'
  );
  const [copied, setCopied] = useState<boolean>(false);

  const verifyCommand = `node verify/verify.mjs ${sampleTxHash}`;

  const copyCommand = () => {
    navigator.clipboard.writeText(verifyCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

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

      <div className="my-5 space-y-4">
        <div>
          <label className="block font-mono text-xs uppercase tracking-wider text-[#576266] mb-1">
            Transaction Hash to Verify
          </label>
          <input
            type="text"
            value={sampleTxHash}
            onChange={(e) => setSampleTxHash(e.target.value)}
            className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2.5 text-xs font-mono text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
          />
        </div>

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

        <div className="p-4 bg-[#DBE7E1] rounded-xl border border-[#12574A33] text-xs font-mono text-[#0C3F35] space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle className="w-4 h-4 text-[#12574A]" />
            <span>Three-Way Match Verification Model</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#2F3B3F]">
            1. <strong>Signed Intent:</strong> Re-derives merchant EIP-712 signer from typed digest.<br/>
            2. <strong>On-Chain Event:</strong> Decodes <code>BillPaid(billId, merchant, payer, amount, paidAt, intentHash)</code>.<br/>
            3. <strong>Balance Delta:</strong> Validates merchant balance increased by exact 6-decimal units.
          </p>
        </div>

        <a
          href={`https://explorer-test.qday.info/tx/${sampleTxHash}`}
          target="_blank"
          rel="noreferrer"
          className="w-full bg-[#11181A] hover:bg-[#2F3B3F] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition flex items-center justify-center gap-2 text-center"
        >
          View on Aevum Block Explorer <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
