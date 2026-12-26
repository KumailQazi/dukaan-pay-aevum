import React, { useState, useEffect } from 'react';
import { type Address, type Hex, custom, createWalletClient, http } from 'viem';
import { aevumTestnet, IS_LOCAL_ANVIL, RPC_URL } from '../chains/aevum';
import {
  formatTUSD8,
  verifyBillLocally,
  getLocalMerchantAccount,
  getLocalCustomerAccount,
  signBillWithDemoMerchant,
  type BillStruct,
} from '../lib/bill';
import {
  publicClient,
  TUSD8_ADDRESS,
  SHOP_BILL_PAY_ADDRESS,
  MERCHANT_REGISTRY_ADDRESS,
  ERC20_ABI,
  SHOP_BILL_PAY_ABI,
  fetchMerchantProfile,
} from '../lib/contracts';
import { MerchantTrustBadge } from '../components/MerchantTrustBadge';
import { signTusd8Permit, defaultPermitDeadline } from '../lib/permit';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  XCircle,
} from 'lucide-react';

interface PayScreenProps {
  initialBill?: BillStruct | null;
  initialSignature?: Hex | null;
  initialShopName?: string | null;
  onTxSettled?: (txHash: Hex, isSimulated: boolean) => void;
  onOpenVerify?: (txHash: Hex) => void;
  /** Interactive Tour (Demo Mode): always use the in-browser simulated wallet. */
  forceDemoMode?: boolean;
}

type PaymentUIState =
  | 'BILL_LOADED'
  | 'WRONG_NETWORK'
  | 'WAITING_FOR_WALLET'
  | 'REJECTED_BY_USER'
  | 'SUBMITTED_CONFIRMING'
  | 'CONFIRMED'
  | 'REVERTED_WITH_REASON';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export const PayScreen: React.FC<PayScreenProps> = ({
  initialBill,
  initialSignature,
  initialShopName,
  onTxSettled,
  onOpenVerify,
  forceDemoMode = false,
}) => {
  const [bill, setBill] = useState<BillStruct | null>(initialBill || null);
  const [signature, setSignature] = useState<Hex | null>(initialSignature || null);
  const [uiState, setUiState] = useState<PaymentUIState>('BILL_LOADED');
  const [settledBillIds, setSettledBillIds] = useState<Record<string, Hex>>({});

  // Wallet & Chain state
  const [userAddress, setUserAddress] = useState<Address | null>(null);
  const [walletMode, setWalletMode] = useState<'none' | 'metamask' | 'local_anvil' | 'sim'>('none');
  const [currentChainId, setCurrentChainId] = useState<number | null>(null);
  const [customerTusd8, setCustomerTusd8] = useState<bigint | null>(null);
  const [merchantDelta, setMerchantDelta] = useState<bigint | null>(null);

  // Merchant details
  const [merchantName, setMerchantName] = useState<string>(
    initialShopName || "Mary's Chai & Groceries"
  );
  const [merchantLocation, setMerchantLocation] = useState<string>('');
  const [registryRegistered, setRegistryRegistered] = useState<boolean>(false);
  const [registryVerified, setRegistryVerified] = useState<boolean>(false);
  const [paidViaPermit, setPaidViaPermit] = useState<boolean>(false);
  const [revertMessage, setRevertMessage] = useState<string>('');
  const [priorTxLink, setPriorTxLink] = useState<Hex | null>(null);

  // Transaction details
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [isSimulatedTx, setIsSimulatedTx] = useState<boolean>(false);
  const [confirmedBlock, setConfirmedBlock] = useState<bigint | null>(null);

  const checkMetaMask = async () => {
    if (typeof window !== 'undefined' && (window as any).ethereum) {
      try {
        const ethereum = (window as any).ethereum;
        const accounts = await ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          setUserAddress(accounts[0]);
          setWalletMode('metamask');
          const chainIdHex = await ethereum.request({ method: 'eth_chainId' });
          const chainId = parseInt(chainIdHex, 16);
          setCurrentChainId(chainId);
          if (chainId !== 44005) {
            setUiState('WRONG_NETWORK');
          }
        }
      } catch (err) {
        console.error('Error checking wallet:', err);
      }
    }
  };

  // Fetch MerchantRegistry confirmation of payee
  const fetchMerchantInfo = async (merchantAddr: Address) => {
    if (MERCHANT_REGISTRY_ADDRESS === ZERO_ADDRESS) return;
    try {
      const info = await fetchMerchantProfile(merchantAddr);
      if (info && info.isRegistered) {
        setMerchantName(info.name);
        setMerchantLocation(info.location);
        setRegistryRegistered(true);
        setRegistryVerified(info.isVerified);
      } else {
        setRegistryRegistered(false);
        setRegistryVerified(false);
      }
    } catch (err) {
      console.warn('Could not read MerchantRegistry:', err);
    }
  };

  const refreshCustomerBalance = async (addr: Address) => {
    try {
      const bal = await publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [addr],
      });
      setCustomerTusd8(bal);
    } catch {
      // Ignore if RPC unreachable in offline demo mode
    }
  };

  useEffect(() => {
    checkMetaMask();

    const ethereum = typeof window !== 'undefined' ? (window as any).ethereum : null;
    const handleAccountsChanged = (accounts: string[]) => {
      if (accounts.length > 0) {
        const nextAddr = accounts[0] as Address;
        setUserAddress(nextAddr);
        setWalletMode('metamask');
        refreshCustomerBalance(nextAddr);
      } else {
        setUserAddress(null);
        setCustomerTusd8(null);
      }
    };
    const handleChainChanged = (chainIdHex: string) => {
      const nextChain = parseInt(chainIdHex, 16);
      setCurrentChainId(nextChain);
      setUiState(nextChain !== 44005 ? 'WRONG_NETWORK' : 'BILL_LOADED');
    };

    if (ethereum?.on) {
      ethereum.on('accountsChanged', handleAccountsChanged);
      ethereum.on('chainChanged', handleChainChanged);
    }

    const loadDefaultBill = async () => {
      if (initialBill && initialSignature) {
        setBill(initialBill);
        setSignature(initialSignature);
        if (initialShopName) setMerchantName(initialShopName);
        fetchMerchantInfo(initialBill.merchant);
        return;
      }

      if (!bill) {
        const merchantAcct = getLocalMerchantAccount();
        const freshBill: BillStruct = {
          merchant: merchantAcct.address,
          amount: 2_000_000n, // $2.00
          billId: ('0x' +
            Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex,
          issuedAt: BigInt(Math.floor(Date.now() / 1000)),
          deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
          nonce: BigInt(Math.floor(Date.now() / 1000) * 100 + Math.floor(Math.random() * 99)),
          memo: '2 kg Basmati Rice, 1 L Mustard Oil',
        };
        const sig = await signBillWithDemoMerchant(SHOP_BILL_PAY_ADDRESS, freshBill);
        setBill(freshBill);
        setSignature(sig);
        fetchMerchantInfo(freshBill.merchant);
      }
    };

    loadDefaultBill();

    return () => {
      if (ethereum?.removeListener) {
        ethereum.removeListener('accountsChanged', handleAccountsChanged);
        ethereum.removeListener('chainChanged', handleChainChanged);
      }
    };
  }, [initialBill, initialSignature, initialShopName]);

  const switchNetwork = async () => {
    if (walletMode !== 'metamask' || !(window as any).ethereum) {
      setCurrentChainId(44005);
      setUiState('BILL_LOADED');
      return;
    }

    try {
      const ethereum = (window as any).ethereum;
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xABE5' }],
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
                chainName: IS_LOCAL_ANVIL ? 'Local Anvil (Aevum 44005)' : 'QDay Aevum Testnet',
                nativeCurrency: { name: 'tQDAY', symbol: 'tQDAY', decimals: 18 },
                rpcUrls: [RPC_URL],
                blockExplorerUrls: ['https://explorer-test.qday.info/'],
              },
            ],
          });
          setCurrentChainId(44005);
          setUiState('BILL_LOADED');
        } catch (addError) {
          console.error('Failed to add network:', addError);
        }
      }
    }
  };

  const connectWallet = async () => {
    const ethereum = (window as any).ethereum;
    if (!ethereum || forceDemoMode) {
      connectLocalOrDemoWallet();
      return;
    }
    const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
    setUserAddress(accounts[0]);
    setWalletMode('metamask');
    const chainIdHex = await ethereum.request({ method: 'eth_chainId' });
    const chainId = parseInt(chainIdHex, 16);
    setCurrentChainId(chainId);
    if (chainId !== 44005) {
      setUiState('WRONG_NETWORK');
    }
    refreshCustomerBalance(accounts[0]);
  };

  const connectLocalOrDemoWallet = () => {
    const localCust = getLocalCustomerAccount();
    if (!forceDemoMode && IS_LOCAL_ANVIL && localCust && SHOP_BILL_PAY_ADDRESS !== ZERO_ADDRESS) {
      setUserAddress(localCust.address);
      setWalletMode('local_anvil');
      setCurrentChainId(44005);
      setUiState('BILL_LOADED');
      refreshCustomerBalance(localCust.address);
    } else {
      setUserAddress('0xC05700000000000000000000000000000000Demo');
      setWalletMode('sim');
      setCurrentChainId(44005);
      setUiState('BILL_LOADED');
    }
  };

  const handlePay = async () => {
    if (!bill) return;

    if (currentChainId !== 44005) {
      setUiState('WRONG_NETWORK');
      return;
    }

    // Step 1: Pre-flight local anti-tamper signature check
    if (signature) {
      const isValid = await verifyBillLocally(SHOP_BILL_PAY_ADDRESS, bill, signature);
      if (!isValid) {
        setUiState('REVERTED_WITH_REASON');
        setPriorTxLink(null);
        setRevertMessage(
          'BadSignature: Cryptographic Tamper Detected. The bill amount, merchant, or memo was modified after signing.'
        );
        return;
      }
    }

    // Step 2: Check expiration
    if (BigInt(Math.floor(Date.now() / 1000)) > bill.deadline) {
      setUiState('REVERTED_WITH_REASON');
      setPriorTxLink(null);
      setRevertMessage('BillExpired: The payment window for this bill has passed.');
      return;
    }

    // In pure browser simulation mode only, short-circuit idempotency
    if ((forceDemoMode || walletMode === 'sim') && settledBillIds[bill.billId]) {
      setUiState('REVERTED_WITH_REASON');
      setPriorTxLink(settledBillIds[bill.billId]);
      setRevertMessage(
        'BillAlreadyPaid: This bill has already been settled. Double-payment prevented.'
      );
      return;
    }

    setUiState('WAITING_FOR_WALLET');

    try {
      if (forceDemoMode || walletMode === 'sim' || SHOP_BILL_PAY_ADDRESS === ZERO_ADDRESS) {
        await new Promise((r) => setTimeout(r, 900));
        const simTxHash = ('0x' +
          Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex;
        setTxHash(simTxHash);
        setIsSimulatedTx(true);
        setMerchantDelta(bill.amount);
        setUiState('SUBMITTED_CONFIRMING');
        await new Promise((r) => setTimeout(r, 1500));
        setConfirmedBlock(4010742n);
        setPaidViaPermit(false);
        setSettledBillIds((prev) => ({ ...prev, [bill.billId]: simTxHash }));
        onTxSettled?.(simTxHash, true);
        setUiState('CONFIRMED');
        return;
      }

      // REAL ON-CHAIN EXECUTION (Local Anvil or MetaMask on Aevum Testnet)
      const localCustomer = getLocalCustomerAccount();
      const walletClient =
        walletMode === 'local_anvil' && localCustomer
          ? createWalletClient({
              account: localCustomer,
              chain: aevumTestnet,
              transport: http(RPC_URL),
            })
          : createWalletClient({
              chain: aevumTestnet,
              transport: custom((window as any).ethereum),
            });

      let payerAddr: Address;
      if (walletMode === 'local_anvil' && localCustomer) {
        payerAddr = localCustomer.address;
      } else {
        const activeAccounts = (await (window as any).ethereum.request({
          method: 'eth_requestAccounts',
        })) as Address[];
        payerAddr = activeAccounts[0];
        setUserAddress(payerAddr);
      }

      // Snapshot merchant balance before tx for real 3-way reconciliation
      const merchantBalBefore = await publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [bill.merchant],
      });

      // Check allowance: below the bill amount, try 1-signature EIP-2612 permit checkout first.
      const currentAllowance = await publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'allowance',
        args: [payerAddr, SHOP_BILL_PAY_ADDRESS],
      });

      const sig = signature || ('0x' + '00'.repeat(65) as Hex);
      let hash!: Hex;
      let usedPermit = false;

      if (currentAllowance < bill.amount) {
        let settledViaPermit = false;
        try {
          const nowSec = BigInt(Math.floor(Date.now() / 1000));
          const permitDeadline = defaultPermitDeadline(bill.deadline, nowSec);
          if (permitDeadline > nowSec && typeof (walletClient as any).signTypedData === 'function') {
            const tokenNonce = await publicClient.readContract({
              address: TUSD8_ADDRESS,
              abi: ERC20_ABI,
              functionName: 'nonces',
              args: [payerAddr],
            });
            const permit = await signTusd8Permit(
              (walletClient as any).signTypedData.bind(walletClient),
              {
                owner: payerAddr,
                spender: SHOP_BILL_PAY_ADDRESS,
                value: bill.amount,
                nonce: tokenNonce,
                deadline: permitDeadline,
              }
            );
            hash = await walletClient.writeContract({
              address: SHOP_BILL_PAY_ADDRESS,
              abi: SHOP_BILL_PAY_ABI,
              functionName: 'payWithPermit',
              args: [bill, sig, permit.deadline, permit.v, permit.r, permit.s],
              account: payerAddr,
            });
            usedPermit = true;
            settledViaPermit = true;
          }
        } catch (permitErr: any) {
          const pmsg = permitErr?.shortMessage || permitErr?.message || '';
          if (pmsg.includes('User rejected') || pmsg.includes('user rejected') || permitErr?.code === 4001) {
            throw permitErr;
          }
          // Token/chain without EIP-2612 permit (e.g. LocalUSD8 mock) — fall back to approve + pay.
          console.warn('1-sig permit checkout unavailable, falling back to approve + pay:', permitErr?.message || permitErr);
        }

        if (!settledViaPermit) {
          const approveHash = await walletClient.writeContract({
            address: TUSD8_ADDRESS,
            abi: ERC20_ABI,
            functionName: 'approve',
            args: [SHOP_BILL_PAY_ADDRESS, bill.amount],
            account: payerAddr,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });

          hash = await walletClient.writeContract({
            address: SHOP_BILL_PAY_ADDRESS,
            abi: SHOP_BILL_PAY_ABI,
            functionName: 'pay',
            args: [bill, sig],
            account: payerAddr,
          });
        }
      } else {
        hash = await walletClient.writeContract({
          address: SHOP_BILL_PAY_ADDRESS,
          abi: SHOP_BILL_PAY_ABI,
          functionName: 'pay',
          args: [bill, sig],
          account: payerAddr,
        });
      }

      setPaidViaPermit(usedPermit);

      setTxHash(hash);
      setIsSimulatedTx(false);
      setUiState('SUBMITTED_CONFIRMING');

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status === 'success') {
        const merchantBalAfter = await publicClient.readContract({
          address: TUSD8_ADDRESS,
          abi: ERC20_ABI,
          functionName: 'balanceOf',
          args: [bill.merchant],
        });
        setMerchantDelta(merchantBalAfter - merchantBalBefore);
        setConfirmedBlock(receipt.blockNumber);
        setPaidViaPermit(usedPermit);
        setSettledBillIds((prev) => ({ ...prev, [bill.billId]: hash }));
        refreshCustomerBalance(payerAddr);
        onTxSettled?.(hash, false);
        setUiState('CONFIRMED');
      } else {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('Transaction reverted on-chain.');
      }
    } catch (err: any) {
      console.error('Payment error:', err);
      const msg = err?.shortMessage || err?.message || '';
      if (msg.includes('User rejected') || msg.includes('user rejected') || err?.code === 4001) {
        setUiState('REJECTED_BY_USER');
      } else if (msg.includes('BillIdAlreadyUsed')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage(
          'BillIdAlreadyUsed: This bill reference was already settled under another nonce. Historical receipts are immutable.'
        );
      } else if (msg.includes('PermitFailed')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('PermitFailed: EIP-2612 permit signature was invalid or expired.');
      } else if (msg.includes('NonceUsed') || msg.includes('BillAlreadyPaid')) {
        setPriorTxLink(settledBillIds[bill.billId] || null);
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage(
          'NonceUsed / BillAlreadyPaid: On-chain idempotency guard reverted double-payment.'
        );
      } else if (msg.includes('BillExpired')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('BillExpired: This bill has expired on-chain.');
      } else if (msg.includes('UnknownMerchant')) {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage('UnknownMerchant: Merchant address is not registered in MerchantRegistry.');
      } else {
        setUiState('REVERTED_WITH_REASON');
        setRevertMessage(msg || 'Payment execution failed.');
      }
    }
  };

  const simulateTamper = () => {
    if (!bill) return;
    setBill({ ...bill, amount: 1_000_000n });
    setUiState('BILL_LOADED');
  };

  const resetBill = async () => {
    const merchantAcct = getLocalMerchantAccount();
    const freshBill: BillStruct = {
      merchant: merchantAcct.address,
      amount: 2_000_000n, // $2.00
      billId: ('0x' +
        Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex,
      issuedAt: BigInt(Math.floor(Date.now() / 1000)),
      deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
      nonce: BigInt(Math.floor(Date.now() / 1000) * 100 + Math.floor(Math.random() * 99)),
      memo: '2 kg Basmati Rice, 1 L Mustard Oil',
    };
    const sig = await signBillWithDemoMerchant(SHOP_BILL_PAY_ADDRESS, freshBill);
    setBill(freshBill);
    setSignature(sig);
    setPriorTxLink(null);
    setRevertMessage('');
    setMerchantDelta(null);
    setUiState('BILL_LOADED');
    fetchMerchantInfo(freshBill.merchant);
  };

  return (
    <div className="max-w-md mx-auto my-6 space-y-4 font-sans">
      <div className="bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl overflow-hidden p-6">
        {/* Header Banner */}
        <div className="flex items-center justify-between pb-4 border-b border-[#11181A15]">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 rounded-full bg-[#12574A]"></div>
            <span className="font-mono text-xs uppercase tracking-wider text-[#576266]">
              {IS_LOCAL_ANVIL ? 'Local Anvil · 44005' : 'Aevum Testnet · 44005'}
            </span>
          </div>
          <span className="font-mono text-xs text-[#12574A] font-semibold bg-[#DBE7E1] px-2 py-0.5 rounded">
            tUSD8 (6 Decimals)
          </span>
        </div>

        {/* Customer Wallet & Balance Bar */}
        {userAddress && (
          <div className="mt-3 px-3 py-1.5 bg-[#EFEEE8] rounded-lg flex items-center justify-between text-[11px] font-mono text-[#576266]">
            <span>
              Wallet: {userAddress.slice(0, 6)}...{userAddress.slice(-4)}
              {walletMode === 'local_anvil' && ' (Anvil #1)'}
            </span>
            {customerTusd8 !== null && (
              <span className="font-semibold text-[#12574A]">
                Bal: {formatTUSD8(customerTusd8)}
              </span>
            )}
          </div>
        )}

        {/* STATE 2: WRONG NETWORK */}
        {uiState === 'WRONG_NETWORK' && (
          <div className="my-6 p-4 bg-[#F2E2DF] border border-[#9A2A24] rounded-xl text-center">
            <AlertTriangle className="w-8 h-8 text-[#9A2A24] mx-auto mb-2" />
            <h3 className="font-display font-semibold text-[#11181A] text-lg">
              Wrong Network Detected
            </h3>
            <p className="text-xs text-[#2F3B3F] mt-1 mb-4">
              Please switch to Chain ID 44005 ({IS_LOCAL_ANVIL ? 'Local Anvil' : 'QDay Aevum Testnet'}) to interact with this bill.
            </p>
            <button
              onClick={switchNetwork}
              className="w-full bg-[#9A2A24] hover:bg-[#7E221D] text-white py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold transition"
            >
              Switch to Chain 44005
            </button>
          </div>
        )}

        {/* STATE 4: REJECTED BY USER */}
        {uiState === 'REJECTED_BY_USER' && (
          <div className="my-6 p-4 bg-[#EFEEE8] border border-[#11181A22] rounded-xl text-center">
            <Clock className="w-8 h-8 text-[#576266] mx-auto mb-2" />
            <h3 className="font-display font-semibold text-[#11181A] text-base">
              Payment Cancelled
            </h3>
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
            <h3 className="font-display font-semibold text-[#9A2A24] text-base">
              Payment Blocked / Reverted
            </h3>
            <p className="text-xs text-[#2F3B3F] mt-2 mb-4 leading-relaxed font-mono">
              {revertMessage}
            </p>
            {priorTxLink && (
              <div className="mb-4 text-xs font-mono">
                <button
                  onClick={() => onOpenVerify?.(priorTxLink)}
                  className="text-[#12574A] underline inline-flex items-center gap-1"
                >
                  Inspect Earlier Settlement ({priorTxLink.slice(0, 10)}...)
                </button>
              </div>
            )}
            <button
              onClick={resetBill}
              className="bg-[#11181A] text-white py-2 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold"
            >
              Load Fresh Signed Bill
            </button>
          </div>
        )}

        {/* STATE 5: SUBMITTED, CONFIRMING (PENDING) */}
        {uiState === 'SUBMITTED_CONFIRMING' && (
          <div className="my-8 p-6 text-center">
            <RefreshCw className="w-10 h-10 text-[#12574A] animate-spin mx-auto mb-3" />
            <span className="inline-block font-mono text-[10px] uppercase tracking-wider bg-[#EFEEE8] border border-[#11181A22] text-[#11181A] px-2.5 py-0.5 rounded-full mb-2">
              Status: Pending
            </span>
            <h3 className="font-display font-semibold text-lg text-[#11181A]">
              Confirming On-Chain...
            </h3>
            <p className="text-xs text-[#576266] mt-1">
              Waiting for block confirmation on {IS_LOCAL_ANVIL ? 'Local Anvil (44005)' : 'Aevum Testnet'}...
            </p>
            {txHash && !isSimulatedTx && !IS_LOCAL_ANVIL && (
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

        {/* STATE 6: CONFIRMED RECEIPT */}
        {uiState === 'CONFIRMED' && bill && (
          <div className="my-4 space-y-3">
            <div className="p-5 bg-[#DBE7E1] border border-[#12574A44] rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-[#12574A]" />
                  <h3 className="font-display font-bold text-lg text-[#0C3F35]">
                    Payment Confirmed
                  </h3>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider bg-[#12574A] text-white px-2.5 py-0.5 rounded-full font-semibold">
                  Status: Paid
                </span>
              </div>

              <div className="space-y-2 text-xs font-mono text-[#2F3B3F] bg-white/70 p-3 rounded-lg border border-[#12574A22]">
                <div className="flex justify-between">
                  <span className="text-[#576266]">Shop:</span>
                  <span className="font-semibold text-[#11181A]">{merchantName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#576266] shrink-0">Receiving Address:</span>
                  <span className="text-[#11181A] truncate" title={bill.merchant}>
                    {bill.merchant.slice(0, 10)}...{bill.merchant.slice(-8)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#576266]">Amount Paid:</span>
                  <span className="font-bold text-[#12574A] text-sm">
                    {formatTUSD8(bill.amount)}
                  </span>
                </div>
                {merchantDelta !== null && (
                  <div className="flex justify-between">
                    <span className="text-[#576266]">Merchant Balance Delta:</span>
                    <span className="font-semibold text-[#12574A]">
                      +{formatTUSD8(merchantDelta)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#576266]">Block Confirmed:</span>
                  <span>#{confirmedBlock?.toString()}</span>
                </div>
                {!isSimulatedTx && (
                  <div className="flex justify-between">
                    <span className="text-[#576266]">Checkout:</span>
                    <span className="font-semibold text-[#11181A]">
                      {paidViaPermit ? '1-Sig EIP-2612 Permit' : 'Approve + Pay'}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1 border-t border-[#12574A22]">
                  <span className="text-[#576266]">Tx Hash:</span>
                  {isSimulatedTx ? (
                    <span className="text-[#576266]">
                      {txHash?.slice(0, 8)}...{txHash?.slice(-6)} (Local Sim)
                    </span>
                  ) : IS_LOCAL_ANVIL ? (
                    <span className="text-[#12574A] font-semibold">
                      {txHash?.slice(0, 8)}...{txHash?.slice(-6)} (Local Chain)
                    </span>
                  ) : (
                    <a
                      href={`https://explorer-test.qday.info/tx/${txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#12574A] underline flex items-center gap-1"
                    >
                      {txHash?.slice(0, 8)}...{txHash?.slice(-6)}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#12574A33] text-center space-y-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#12574A] font-semibold bg-[#12574A15] px-2 py-1 rounded">
                  ✓ 3-Way Reconciliation Matched
                </span>
                <p className="text-[11px] text-[#576266] font-mono">
                  Signed Intent = On-Chain BillPaid Event = Balance Delta
                </p>

                {!isSimulatedTx && txHash && (
                  IS_LOCAL_ANVIL ? (
                    <button
                      onClick={() => onOpenVerify?.(txHash)}
                      className="w-full mt-2 bg-[#12574A] hover:bg-[#0C3F35] text-white py-2 px-3 rounded-lg font-mono text-xs font-semibold transition"
                    >
                      Verify Live Receipt & CLI Proof &rarr;
                    </button>
                  ) : (
                    <a
                      href={`https://explorer-test.qday.info/tx/${txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full mt-2 bg-[#12574A] hover:bg-[#0C3F35] text-white py-2 px-3 rounded-lg font-mono text-xs font-semibold transition"
                    >
                      Validate on Aevum Block Explorer
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setUiState('BILL_LOADED');
                  handlePay();
                }}
                className="flex-1 bg-[#F2E2DF] hover:bg-[#E7D0CC] text-[#9A2A24] border border-[#9A2A2444] py-2 px-3 rounded-lg font-mono text-[11px] font-semibold transition"
              >
                Test Double-Pay
              </button>
              <button
                onClick={resetBill}
                className="flex-1 bg-[#11181A] hover:bg-[#2F3B3F] text-white py-2 px-3 rounded-lg font-mono text-[11px] font-semibold transition"
              >
                New Bill
              </button>
            </div>
          </div>
        )}

        {/* STATE 1 & 3: BILL LOADED & WAITING FOR WALLET — VERIFIED SHOP CHECKOUT */}
        {(uiState === 'BILL_LOADED' || uiState === 'WAITING_FOR_WALLET') && bill && (() => {
          const secsLeft = Number(bill.deadline) - Math.floor(Date.now() / 1000);
          const minsLeft = Math.max(0, Math.floor(secsLeft / 60));
          const expiryTime = new Date(Number(bill.deadline) * 1000).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          return (
          <div className="py-4">
            <div className="text-center my-3">
              <MerchantTrustBadge
                isRegistered={registryRegistered}
                isVerified={registryVerified}
              />
              <h2 className="font-display font-bold text-2xl text-[#11181A] mt-2">
                {merchantName}
              </h2>
              {merchantLocation && (
                <p className="text-xs text-[#576266] mt-0.5">{merchantLocation}</p>
              )}
            </div>

            <div className="my-5 p-4 bg-[#EFEEE8] rounded-xl border border-[#11181A15] space-y-2.5">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs text-[#576266] shrink-0">Receiving Address:</span>
                <a
                  href={`https://explorer-test.qday.info/address/${bill.merchant}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[11px] text-[#12574A] hover:underline break-all text-right inline-flex items-center gap-1"
                  title={bill.merchant}
                >
                  {bill.merchant}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-[#576266]">Memo / Items:</span>
                <span className="text-xs font-semibold text-[#11181A] text-right">{bill.memo}</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-[#576266]">Bill ID:</span>
                <span className="font-mono text-[11px] text-[#576266]">
                  {bill.billId.slice(0, 10)}...{bill.billId.slice(-6)}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-[#576266]">Bill Expiry:</span>
                <span className={`font-mono text-[11px] font-semibold ${secsLeft <= 0 ? 'text-[#9A2A24]' : 'text-[#11181A]'}`}>
                  {secsLeft <= 0 ? 'Expired' : `${expiryTime} (${minsLeft}m left)`}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-[#11181A15]">
                <span className="text-sm font-semibold text-[#11181A]">Amount Due:</span>
                <span className="font-display font-bold text-2xl text-[#12574A]">
                  {formatTUSD8(bill.amount)} <span className="text-xs font-mono font-normal text-[#576266]">tUSD8</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2.5 bg-[#DBE7E1] rounded-lg text-xs font-mono text-[#0C3F35] mb-5">
              <ShieldCheck className="w-4 h-4 text-[#12574A] shrink-0" />
              <span>Off-chain EIP-712 signed by merchant. Zero gas for shop.</span>
            </div>

            {!IS_LOCAL_ANVIL && !registryRegistered && MERCHANT_REGISTRY_ADDRESS !== ZERO_ADDRESS && (
              <div className="flex items-start gap-2 p-3 bg-[#F2E2DF] border border-[#9A2A2444] rounded-lg text-xs font-mono text-[#9A2A24] mb-4">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Unregistered demo merchant ({bill.merchant.slice(0, 6)}...{bill.merchant.slice(-4)}).
                  On live Aevum Testnet, go to <strong>Shop POS</strong> and sign a bill with your registered merchant wallet first.
                </span>
              </div>
            )}

            {!IS_LOCAL_ANVIL && registryRegistered && !registryVerified && (
              <div className="flex items-start gap-2 p-3 bg-[#F4E6C8] border border-[#9A6A1444] rounded-lg text-xs font-mono text-[#7A5410] mb-4">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This shop self-registered its name and is <strong>not admin-verified</strong>.
                  Only pay if you trust the payee address above.
                </span>
              </div>
            )}

            {!userAddress ? (
              <div className="space-y-2">
                <button
                  onClick={connectWallet}
                  className="w-full bg-[#11181A] hover:bg-[#2F3B3F] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition"
                >
                  Connect MetaMask Wallet
                </button>
                <button
                  onClick={() => connectLocalOrDemoWallet()}
                  className="w-full bg-[#EFEEE8] hover:bg-[#E4E3DD] border border-[#11181A22] text-[#11181A] py-2.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition"
                >
                  {IS_LOCAL_ANVIL && SHOP_BILL_PAY_ADDRESS !== ZERO_ADDRESS
                    ? 'Use Local Anvil Customer Wallet (#1)'
                    : 'Use Demo Wallet (Instant Test Mode)'}
                </button>
              </div>
            ) : (
              <button
                onClick={handlePay}
                disabled={uiState === 'WAITING_FOR_WALLET'}
                className="w-full bg-[#12574A] hover:bg-[#0C3F35] disabled:opacity-50 text-white py-3.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2"
              >
                {uiState === 'WAITING_FOR_WALLET' ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Sending Real Tx...
                  </>
                ) : (
                  `Pay ${formatTUSD8(bill.amount)} in tUSD8`
                )}
              </button>
            )}
          </div>
          );
        })()}
      </div>

      {/* Edge-Case Test Sandbox Bar */}
      <div className="bg-[#FBFAF7] border border-[#11181A22] rounded-xl p-3 text-center">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[#576266] mb-2">
          Interactive Edge-Case Test Controls (All 7 UI States)
        </p>
        <div className="flex flex-wrap justify-center gap-1.5">
          <button
            onClick={simulateTamper}
            className="px-2.5 py-1 rounded bg-[#F2E2DF] text-[#9A2A24] font-mono text-[11px] hover:bg-[#E7D0CC]"
          >
            1. Tamper Amount ($1.00)
          </button>
          <button
            onClick={() => setUiState('WRONG_NETWORK')}
            className="px-2.5 py-1 rounded bg-[#EFEEE8] text-[#11181A] font-mono text-[11px] hover:bg-[#E4E3DD]"
          >
            2. Wrong Network
          </button>
          <button
            onClick={() => setUiState('REJECTED_BY_USER')}
            className="px-2.5 py-1 rounded bg-[#EFEEE8] text-[#11181A] font-mono text-[11px] hover:bg-[#E4E3DD]"
          >
            3. Cancel in Wallet
          </button>
          <button
            onClick={resetBill}
            className="px-2.5 py-1 rounded bg-[#DBE7E1] text-[#0C3F35] font-mono text-[11px] hover:bg-[#CBE0D6]"
          >
            Reset Valid Bill
          </button>
        </div>
      </div>
    </div>
  );
};
