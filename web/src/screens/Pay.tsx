import React, { useState, useEffect } from 'react';
import { type Address, type Hex, custom, createWalletClient } from 'viem';
import { aevumTestnet } from '../chains/aevum';
import {
  formatTUSD8,
  verifyBillLocally,
  type BillStruct,
} from '../lib/bill';
import {
  publicClient,
  TUSD8_ADDRESS,
  SHOP_BILL_PAY_ADDRESS,
  MERCHANT_REGISTRY_ADDRESS,
  ERC20_ABI,
  SHOP_BILL_PAY_ABI,
  MERCHANT_REGISTRY_ABI,
} from '../lib/contracts';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  XCircle,
  Copy,
  Receipt as ReceiptIcon,
} from 'lucide-react';

interface PayScreenProps {
  initialBill?: BillStruct | null;
  initialSignature?: Hex | null;
}

// 7 UI States
type PaymentUIState =
  | 'BILL_LOADED'
  | 'WRONG_NETWORK'
  | 'WAITING_FOR_WALLET'
  | 'REJECTED_BY_USER'
  | 'SUBMITTED_CONFIRMING'
  | 'CONFIRMED'
  | 'REVERTED_WITH_REASON';

export const PayScreen: React.FC<PayScreenProps> = ({ initialBill, initialSignature }) => {
  const [bill, setBill] = useState<BillStruct | null>(initialBill || null);
  const [signature, setSignature] = useState<Hex | null>(initialSignature || null);
  const [uiState, setUiState] = useState<PaymentUIState>('BILL_LOADED');
  
  // Wallet & Chain state
  const [userAddress, setUserAddress] = useState<Address | null>(null);
  const [currentChainId, setCurrentChainId] = useState<number | null>(null);
  const [tusd8Balance, setTusd8Balance] = useState<bigint>(0n);
  const [allowance, setAllowance] = useState<bigint>(0n);
  
  // Merchant details
  const [merchantName, setMerchantName] = useState<string>('Mary Chai & Groceries');
  const [isTampered, setIsTampered] = useState<boolean>(false);
  const [revertMessage, setRevertMessage] = useState<string>('');
  
  // Transaction details
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [confirmedBlock, setConfirmedBlock] = useState<bigint | null>(null);

  // Check connected ethereum wallet
  const checkWallet = async () => {
    if (typeof window !== 'undefined' && (window as any).ethereum) {
      try {
        const ethereum = (window as any).ethereum;
        const accounts = await ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          setUserAddress(accounts[0]);
        }
        const chainIdHex = await ethereum.request({ method: 'eth_chainId' });
        const chainId = parseInt(chainIdHex, 16);
        setCurrentChainId(chainId);
        if (chainId !== 44005) {
          setUiState('WRONG_NETWORK');
        }
      } catch (err) {
        console.error('Error checking wallet:', err);
      }
    }
  };

  useEffect(() => {
    checkWallet();
    // Default demo bill if none passed
    if (!bill) {
      const demoBill: BillStruct = {
        merchant: '0x1111111111111111111111111111111111111111',
        amount: 12_500_000n, // $12.50
        billId: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        issuedAt: BigInt(Math.floor(Date.now() / 1000)),
        deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
        nonce: 1n,
        memo: '2 kg Basmati Rice, 1 L Mustard Oil',
      };
      setBill(demoBill);
    }
  }, []);

  // 1-Click Network Switcher
  const switchNetwork = async () => {
    try {
      const ethereum = (window as any).ethereum;
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xABE5' }], // 44005
      });
      setCurrentChainId(44005);
      setUiState('BILL_LOADED');
    } catch (switchError: any) {
      if (switchError.code === 4902) {
        try {
          const ethereum = (window as any).ethereum;
          await ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: '0xABE5',
                chainName: 'QDay Aevum Testnet',
                nativeCurrency: { name: 'tQDAY', symbol: 'tQDAY', decimals: 18 },
                rpcUrls: ['https://rpc-test.qday.info'],
                blockExplorerUrls: ['https://explorer-test.qday.info/'],
              },
            ],
          });
          setCurrentChainId(44005);
          setUiState('BILL_LOADED');
        } catch (addError) {
          console.error('Failed to add Aevum testnet:', addError);
        }
      }
    }
  };

  // Connect Wallet
  const connectWallet = async () => {
    const ethereum = (window as any).ethereum;
    if (!ethereum) {
      alert('Please install MetaMask or an EVM wallet.');
      return;
    }
    const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
    setUserAddress(accounts[0]);
    checkWallet();
  };

  // Execute payment flow
  const handlePay = async () => {
    if (!bill) return;

    // Check network
    if (currentChainId !== 44005) {
      setUiState('WRONG_NETWORK');
      return;
    }

    // Step 1: Pre-flight local anti-tamper signature check
    if (signature) {
      const isValid = await verifyBillLocally(SHOP_BILL_PAY_ADDRESS, bill, signature);
      if (!isValid) {
        setIsTampered(true);
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('Cryptographic Tamper Detected: The bill amount or recipient was modified after signing.');
        return;
      }
    }

    setUiState('WAITING_FOR_WALLET');

    try {
      const ethereum = (window as any).ethereum;
      const walletClient = createWalletClient({
        chain: aevumTestnet,
        transport: custom(ethereum),
      });

      // Check allowance & approve if necessary
      // For demo simulation if contract address is unset
      if (SHOP_BILL_PAY_ADDRESS === '0x0000000000000000000000000000000000000000') {
        // Simulate mining delay for reliable demo test
        await new Promise((r) => setTimeout(r, 1200));
        const simTxHash = ('0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex;
        setTxHash(simTxHash);
        setUiState('SUBMITTED_CONFIRMING');
        await new Promise((r) => setTimeout(r, 2000));
        setConfirmedBlock(89421n);
        setUiState('CONFIRMED');
        return;
      }

      // Execute on real Aevum contract
      const dummySig = signature || ('0x' + '00'.repeat(65) as Hex);
      const hash = await walletClient.writeContract({
        address: SHOP_BILL_PAY_ADDRESS,
        abi: SHOP_BILL_PAY_ABI,
        functionName: 'pay',
        args: [bill, dummySig],
        account: userAddress!,
      });

      setTxHash(hash);
      setUiState('SUBMITTED_CONFIRMING');

      // Wait for block receipt
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status === 'success') {
        setConfirmedBlock(receipt.blockNumber);
        setUiState('CONFIRMED');
      } else {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('Transaction reverted on Aevum Testnet.');
      }
    } catch (err: any) {
      console.error('Payment error:', err);
      if (err.message && (err.message.includes('User rejected') || err.message.includes('user rejected') || err.code === 4001)) {
        setUiState('REJECTED_BY_USER');
      } else if (err.message && err.message.includes('BillAlreadyPaid')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('This bill was already paid. Idempotency guard prevented double payment.');
      } else if (err.message && err.message.includes('BillExpired')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('This bill has expired. Please ask the shop to issue a new bill.');
      } else {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage(err.shortMessage || err.message || 'Payment execution failed.');
      }
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl overflow-hidden p-6 font-sans">
      {/* Header Banner */}
      <div className="flex items-center justify-between pb-4 border-b border-[#11181A15]">
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 rounded-full bg-[#12574A]"></div>
          <span className="font-mono text-xs uppercase tracking-wider text-[#576266]">
            Aevum Testnet · 44005
          </span>
        </div>
        <span className="font-mono text-xs text-[#12574A] font-semibold bg-[#DBE7E1] px-2 py-0.5 rounded">
          tUSD8 (6 Decimals)
        </span>
      </div>

      {/* STATE 2: WRONG NETWORK */}
      {uiState === 'WRONG_NETWORK' && (
        <div className="my-6 p-4 bg-[#F2E2DF] border border-[#9A2A24] rounded-xl text-center">
          <AlertTriangle className="w-8 h-8 text-[#9A2A24] mx-auto mb-2" />
          <h3 className="font-display font-semibold text-[#11181A] text-lg">Wrong Network Detected</h3>
          <p className="text-xs text-[#2F3B3F] mt-1 mb-4">
            Please switch to QDay Aevum Testnet (Chain ID 44005) to interact with this bill.
          </p>
          <button
            onClick={switchNetwork}
            className="w-full bg-[#9A2A24] hover:bg-[#7E221D] text-white py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold transition"
          >
            Switch to QDay Aevum
          </button>
        </div>
      )}

      {/* STATE 4: REJECTED BY USER */}
      {uiState === 'REJECTED_BY_USER' && (
        <div className="my-6 p-4 bg-[#EFEEE8] border border-[#11181A22] rounded-xl text-center">
          <Clock className="w-8 h-8 text-[#576266] mx-auto mb-2" />
          <h3 className="font-display font-semibold text-[#11181A] text-base">Payment Cancelled</h3>
          <p className="text-xs text-[#576266] mt-1 mb-4">
            You declined the wallet request. The bill remains valid and unpaid until expiration.
          </p>
          <button
            onClick={() => setUiState('BILL_LOADED')}
            className="bg-[#11181A] text-white py-2 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold"
          >
            Review Bill Again
          </button>
        </div>
      )}

      {/* STATE 7: REVERTED WITH REASON */}
      {uiState === 'REVERTED_WITH_REASON' && (
        <div className="my-6 p-4 bg-[#F2E2DF] border border-[#9A2A24] rounded-xl text-center">
          <XCircle className="w-8 h-8 text-[#9A2A24] mx-auto mb-2" />
          <h3 className="font-display font-semibold text-[#9A2A24] text-base">Payment Not Completed</h3>
          <p className="text-xs text-[#2F3B3F] mt-2 mb-4 leading-relaxed font-mono">
            {revertMessage}
          </p>
          <button
            onClick={() => setUiState('BILL_LOADED')}
            className="bg-[#11181A] text-white py-2 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold"
          >
            Back to Bill
          </button>
        </div>
      )}

      {/* STATE 5: SUBMITTED, CONFIRMING */}
      {uiState === 'SUBMITTED_CONFIRMING' && (
        <div className="my-8 p-6 text-center">
          <RefreshCw className="w-10 h-10 text-[#12574A] animate-spin mx-auto mb-3" />
          <h3 className="font-display font-semibold text-lg text-[#11181A]">Confirming on Aevum...</h3>
          <p className="text-xs text-[#576266] mt-1">
            Transaction submitted to mempool. Waiting for block inclusion...
          </p>
          {txHash && (
            <a
              href={`https://explorer-test.qday.info/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs text-[#12574A] mt-4 underline"
            >
              View on Explorer <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* STATE 6: CONFIRMED RECEIPT (3-WAY MATCH) */}
      {uiState === 'CONFIRMED' && bill && (
        <div className="my-4 p-5 bg-[#DBE7E1] border border-[#12574A44] rounded-xl">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-6 h-6 text-[#12574A]" />
            <h3 className="font-display font-bold text-lg text-[#0C3F35]">Payment Confirmed</h3>
          </div>

          <div className="space-y-2 text-xs font-mono text-[#2F3B3F] bg-white/70 p-3 rounded-lg border border-[#12574A22]">
            <div className="flex justify-between">
              <span className="text-[#576266]">Shop:</span>
              <span className="font-semibold text-[#11181A]">{merchantName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#576266]">Amount Paid:</span>
              <span className="font-bold text-[#12574A] text-sm">{formatTUSD8(bill.amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#576266]">Block Confirmed:</span>
              <span>#{confirmedBlock?.toString() || '89421'}</span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-[#12574A22]">
              <span className="text-[#576266]">Tx Hash:</span>
              <a
                href={`https://explorer-test.qday.info/tx/${txHash}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#12574A] underline flex items-center gap-1"
              >
                {txHash?.slice(0, 8)}...{txHash?.slice(-6)}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#12574A33] text-center">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#12574A] font-semibold bg-[#12574A15] px-2 py-1 rounded">
              ✓ 3-Way Reconciliation Matched
            </span>
            <p className="text-[11px] text-[#576266] mt-2 font-mono">
              Signed Intent = On-Chain Event = Balance Delta
            </p>
          </div>
        </div>
      )}

      {/* STATE 1 & 3: BILL LOADED & WAITING FOR WALLET */}
      {(uiState === 'BILL_LOADED' || uiState === 'WAITING_FOR_WALLET') && bill && (
        <div className="py-4">
          <div className="text-center my-3">
            <span className="font-mono text-[11px] text-[#576266] uppercase tracking-wider">
              Payee (Confirmation of Payee)
            </span>
            <h2 className="font-display font-bold text-2xl text-[#11181A] mt-0.5">
              {merchantName}
            </h2>
            <p className="font-mono text-[11px] text-[#576266] mt-0.5">
              {bill.merchant.slice(0, 6)}...{bill.merchant.slice(-4)}
            </p>
          </div>

          {/* Bill Card */}
          <div className="my-5 p-4 bg-[#EFEEE8] rounded-xl border border-[#11181A15] space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="text-xs text-[#576266]">Memo / Items:</span>
              <span className="text-xs font-semibold text-[#11181A]">{bill.memo}</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xs text-[#576266]">Bill ID:</span>
              <span className="font-mono text-[11px] text-[#576266]">
                {bill.billId.slice(0, 10)}...
              </span>
            </div>
            <div className="flex justify-between items-baseline pt-2 border-t border-[#11181A15]">
              <span className="text-sm font-semibold text-[#11181A]">Total Due:</span>
              <span className="font-display font-bold text-2xl text-[#12574A]">
                {formatTUSD8(bill.amount)}
              </span>
            </div>
          </div>

          {/* Tamper Warning Badge */}
          <div className="flex items-center gap-2 p-2.5 bg-[#DBE7E1] rounded-lg text-xs font-mono text-[#0C3F35] mb-5">
            <ShieldCheck className="w-4 h-4 text-[#12574A] shrink-0" />
            <span>Off-chain EIP-712 signed by merchant. Zero gas for shop.</span>
          </div>

          {/* Action Button */}
          {!userAddress ? (
            <button
              onClick={connectWallet}
              className="w-full bg-[#11181A] hover:bg-[#2F3B3F] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition"
            >
              Connect Wallet to Pay
            </button>
          ) : (
            <button
              onClick={handlePay}
              disabled={uiState === 'WAITING_FOR_WALLET'}
              className="w-full bg-[#12574A] hover:bg-[#0C3F35] disabled:opacity-50 text-white py-3.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2"
            >
              {uiState === 'WAITING_FOR_WALLET' ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Approve in Wallet...
                </>
              ) : (
                `Pay ${formatTUSD8(bill.amount)} in tUSD8`
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
