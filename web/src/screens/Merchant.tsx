import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { type Address, type Hex, createWalletClient, custom } from 'viem';
import { aevumTestnet } from '../chains/aevum';
import {
  EIP712_DOMAIN,
  BILL_TYPES,
  parseTUSD8,
  serializeBill,
  getLocalMerchantAccount,
  signBillWithDemoMerchant,
  type BillStruct,
} from '../lib/bill';
import { IS_LOCAL_ANVIL } from '../chains/aevum';
import { SHOP_BILL_PAY_ADDRESS, fetchMerchantProfile, type MerchantProfile } from '../lib/contracts';
import { MerchantTrustBadge } from '../components/MerchantTrustBadge';
import { ZReportPanel } from '../components/ZReportPanel';
import { Store, ArrowRight, Copy, Check } from 'lucide-react';

interface MerchantScreenProps {
  onBillCreated: (bill: BillStruct, signature: Hex, shopName: string) => void;
}

export const MerchantScreen: React.FC<MerchantScreenProps> = ({ onBillCreated }) => {
  const [shopName, setShopName] = useState<string>("Mary's Chai & Groceries");
  const [memo, setMemo] = useState<string>('2 kg Basmati Rice, 1 L Mustard Oil');
  const [amountStr, setAmountStr] = useState<string>('2.00');
  const [signedBill, setSignedBill] = useState<{ bill: BillStruct; sig: Hex; mode: 'wallet' | 'demo' } | null>(null);
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [connectedWallet, setConnectedWallet] = useState<Address | null>(null);
  const [connectedAccounts, setConnectedAccounts] = useState<Address[]>([]);
  const [merchantProfile, setMerchantProfile] = useState<MerchantProfile | null>(null);

  useEffect(() => {
    if (!connectedWallet) {
      setMerchantProfile(null);
      return;
    }
    fetchMerchantProfile(connectedWallet).then(setMerchantProfile);
  }, [connectedWallet]);

  useEffect(() => {
    const ethereum = typeof window !== 'undefined' ? (window as any).ethereum : null;
    if (!ethereum) return;
    ethereum.request({ method: 'eth_accounts' }).then((accs: string[]) => {
      if (accs?.length > 0) {
        setConnectedAccounts(accs as Address[]);
        setConnectedWallet(accs[0] as Address);
      }
    }).catch(() => {});
    const onAccountsChanged = (accs: string[]) => {
      setConnectedAccounts((accs || []) as Address[]);
      setConnectedWallet(accs?.length > 0 ? (accs[0] as Address) : null);
    };
    ethereum.on?.('accountsChanged', onAccountsChanged);
    return () => {
      ethereum.removeListener?.('accountsChanged', onAccountsChanged);
    };
  }, []);

  const handleSwitchSigner = async () => {
    const ethereum = typeof window !== 'undefined' ? (window as any).ethereum : null;
    if (!ethereum) return;
    try {
      await ethereum.request({
        method: 'wallet_requestPermissions',
        params: [{ eth_accounts: {} }],
      });
      const accs = (await ethereum.request({ method: 'eth_accounts' })) as Address[];
      setConnectedAccounts(accs || []);
      if (accs?.length > 0) setConnectedWallet(accs[0]);
    } catch {
      // User closed picker
    }
  };

  const createBillPayload = (merchantAddr: Address): BillStruct => {
    const amountUnits = parseTUSD8(amountStr);
    const randomNonce = BigInt(Math.floor(Math.random() * 1_000_000) + 1);
    const randomBillId = ('0x' +
      Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex;

    return {
      merchant: merchantAddr,
      amount: amountUnits,
      billId: randomBillId,
      issuedAt: BigInt(Math.floor(Date.now() / 1000)),
      deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
      nonce: randomNonce,
      memo,
    };
  };

  const handleSignWithWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSigning(true);

    try {
      const ethereum = (window as any).ethereum;
      if (!ethereum) {
        // Fall back to ephemeral demo EIP-712 signer if no browser wallet is installed
        await handleSignDemo();
        return;
      }

      const accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as Address[];
      const merchantAddr: Address =
        connectedWallet && accounts.some((a) => a.toLowerCase() === connectedWallet.toLowerCase())
          ? connectedWallet
          : accounts[0];
      const bill = createBillPayload(merchantAddr);

      const walletClient = createWalletClient({
        chain: aevumTestnet,
        transport: custom(ethereum),
      });

      const signature = await walletClient.signTypedData({
        account: merchantAddr,
        domain: {
          ...EIP712_DOMAIN,
          verifyingContract: SHOP_BILL_PAY_ADDRESS,
        },
        types: BILL_TYPES,
        primaryType: 'Bill',
        message: bill,
      });

      setSignedBill({ bill, sig: signature, mode: 'wallet' });
    } catch (err: any) {
      console.error('Failed to sign bill:', err);
      alert('Signature rejected or wallet error: ' + (err.shortMessage || err.message));
    } finally {
      setIsSigning(false);
    }
  };

  const handleSignDemo = async () => {
    setIsSigning(true);
    try {
      const localMerchant = getLocalMerchantAccount();
      const bill = createBillPayload(localMerchant.address);
      const signature = await signBillWithDemoMerchant(SHOP_BILL_PAY_ADDRESS, bill);
      setSignedBill({ bill, sig: signature, mode: 'demo' });
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-6 space-y-4 font-sans">
    <div className="bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl p-6">
      <div className="flex items-center justify-between gap-2.5 pb-4 border-b border-[#11181A15]">
        <div className="flex items-center gap-2.5">
          <Store className="w-5 h-5 text-[#12574A]" />
          <div>
            <h2 className="font-display font-bold text-lg text-[#11181A]">Shop POS Terminal</h2>
            <p className="font-mono text-xs text-[#576266]">
              Create and sign verifiable bills with EIP-712 (Zero Gas)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {connectedAccounts.length > 1 ? (
            <select
              value={connectedWallet || connectedAccounts[0]}
              onChange={(e) => setConnectedWallet(e.target.value as Address)}
              className="font-mono text-[11px] bg-[#EFEEE8] border border-[#11181A22] px-2 py-1 rounded-lg text-[#11181A]"
            >
              {connectedAccounts.map((acc) => (
                <option key={acc} value={acc}>
                  Signer: {acc.slice(0, 6)}...{acc.slice(-4)}
                </option>
              ))}
            </select>
          ) : connectedWallet ? (
            <span className="font-mono text-[11px] bg-[#EFEEE8] border border-[#11181A22] px-2.5 py-1 rounded-lg text-[#11181A]">
              Signer: {connectedWallet.slice(0, 6)}...{connectedWallet.slice(-4)}
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleSwitchSigner}
            className="font-mono text-[10px] uppercase tracking-wider bg-white hover:bg-[#EFEEE8] border border-[#11181A22] px-2 py-1 rounded-lg text-[#12574A] font-semibold transition"
          >
            Switch
          </button>
        </div>
      </div>

      {connectedWallet && (
        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#576266]">Payee trust tier</span>
          <MerchantTrustBadge
            isRegistered={merchantProfile?.isRegistered ?? false}
            isVerified={merchantProfile?.isVerified ?? false}
          />
        </div>
      )}

      {!signedBill ? (
        <form onSubmit={handleSignWithWallet} className="my-5 space-y-4">
          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-[#576266] mb-1">
              Shop Name (Confirmation of Payee)
            </label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              required
              className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2.5 text-sm text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-[#576266] mb-1">
              Bill Items / Memo
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              required
              className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg p-2.5 text-sm text-[#11181A] focus:outline-none focus:ring-2 focus:ring-[#12574A]"
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-[#576266] mb-1">
              Amount Due ($ tUSD8)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-[#576266] font-mono text-sm">$</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                required
                className="w-full bg-[#EFEEE8] border border-[#11181A22] rounded-lg pl-7 pr-3 py-2.5 text-sm text-[#11181A] font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#12574A]"
              />
            </div>
            <p className="text-[11px] font-mono text-[#576266] mt-1">
              Settles in 6-decimal tUSD8 tokens on QDay Aevum Testnet.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="submit"
              disabled={isSigning}
              className="w-full bg-[#12574A] hover:bg-[#0C3F35] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2"
            >
              {isSigning ? 'Signing EIP-712 Bill...' : 'Sign Bill (0 Gas for Shop)'}
            </button>
            <button
              type="button"
              onClick={handleSignDemo}
              disabled={isSigning}
              className="w-full bg-[#EFEEE8] hover:bg-[#E4E3DD] border border-[#11181A22] text-[#11181A] py-2.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition"
            >
              {IS_LOCAL_ANVIL
                ? 'Sign with Local Anvil Merchant (#0, 0 Gas)'
                : 'Quick Demo Sign (No MetaMask Required)'}
            </button>
          </div>
        </form>
      ) : (() => {
        const payLink =
          typeof window !== 'undefined'
            ? `${window.location.origin}/?pay=${encodeURIComponent(
                JSON.stringify({
                  bill: serializeBill(signedBill.bill),
                  sig: signedBill.sig,
                  shopName,
                })
              )}`
            : '';
        return (
        <div className="my-6 text-center">
          <div className="p-4 bg-[#DBE7E1] border border-[#12574A33] rounded-xl inline-block mx-auto mb-4">
            <QRCodeSVG
              value={payLink}
              size={180}
              level="M"
            />
          </div>

          <h3 className="font-display font-bold text-lg text-[#11181A]">
            One-Time QR Bill Signed ({signedBill.mode === 'demo' ? 'Demo EIP-712' : 'Wallet EIP-712'})
          </h3>
          <p className="font-mono text-xs text-[#576266] mt-1">
            Rejects changed, expired, or reused bills on-chain. Scan QR or open Customer Pay directly.
          </p>

          <div className="p-3 bg-[#EFEEE8] rounded-lg border border-[#11181A15] text-left text-xs font-mono text-[#2F3B3F] my-4 space-y-1">
            <div><strong>Shop:</strong> {shopName}</div>
            <div><strong>Merchant:</strong> {signedBill.bill.merchant}</div>
            <div><strong>Items:</strong> {memo}</div>
            <div><strong>Amount:</strong> ${amountStr} tUSD8 ({signedBill.bill.amount.toString()} raw units)</div>
            <div className="truncate"><strong>Sig:</strong> {signedBill.sig.slice(0, 26)}...</div>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => onBillCreated(signedBill.bill, signedBill.sig, shopName)}
              className="w-full bg-[#12574A] hover:bg-[#0C3F35] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2"
            >
              Open Customer Pay Screen <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(payLink);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="w-full bg-[#EFEEE8] hover:bg-[#E4E3DD] border border-[#11181A22] text-[#11181A] py-2.5 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-semibold transition flex items-center justify-center gap-2"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#12574A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'One-Time Bill Link Copied' : 'Copy One-Time Bill Link'}
            </button>
            <button
              onClick={() => setSignedBill(null)}
              className="w-full bg-[#11181A] hover:bg-[#2F3B3F] text-white py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold"
            >
              Create Another Bill
            </button>
          </div>
        </div>
        );
      })()}
    </div>
    <ZReportPanel
      defaultMerchant={connectedWallet ?? (getLocalMerchantAccount().address as Address)}
    />
    </div>
  );
};
