import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { type Address, type Hex, createWalletClient, custom } from 'viem';
import { aevumTestnet } from '../chains/aevum';
import { EIP712_DOMAIN, BILL_TYPES, parseTUSD8, type BillStruct } from '../lib/bill';
import { SHOP_BILL_PAY_ADDRESS } from '../lib/contracts';
import { Store, QrCode, CheckCircle2, ArrowRight } from 'lucide-react';

interface MerchantScreenProps {
  onBillCreated: (bill: BillStruct, signature: Hex) => void;
}

export const MerchantScreen: React.FC<MerchantScreenProps> = ({ onBillCreated }) => {
  const [shopName, setShopName] = useState<string>("Mary's Chai & Groceries");
  const [memo, setMemo] = useState<string>('2 kg Basmati Rice, 1 L Mustard Oil');
  const [amountStr, setAmountStr] = useState<string>('12.50');
  const [signedBill, setSignedBill] = useState<{ bill: BillStruct; sig: Hex } | null>(null);
  const [isSigning, setIsSigning] = useState<boolean>(false);

  const handleCreateAndSign = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSigning(true);

    try {
      const ethereum = (window as any).ethereum;
      let merchantAddr: Address = '0x1111111111111111111111111111111111111111';

      if (ethereum) {
        const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
        if (accounts.length > 0) merchantAddr = accounts[0];
      }

      const amountUnits = parseTUSD8(amountStr);
      const randomNonce = BigInt(Math.floor(Math.random() * 1_000_000));
      const randomBillId = ('0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) as Hex;

      const bill: BillStruct = {
        merchant: merchantAddr,
        amount: amountUnits,
        billId: randomBillId,
        issuedAt: BigInt(Math.floor(Date.now() / 1000)),
        deadline: BigInt(Math.floor(Date.now() / 1000) + 3600), // 1 hour
        nonce: randomNonce,
        memo,
      };

      let signature: Hex = '0x00';

      if (ethereum) {
        const walletClient = createWalletClient({
          chain: aevumTestnet,
          transport: custom(ethereum),
        });

        // EIP-712 off-chain signature (ZERO GAS)
        signature = await walletClient.signTypedData({
          account: merchantAddr,
          domain: {
            ...EIP712_DOMAIN,
            verifyingContract: SHOP_BILL_PAY_ADDRESS,
          },
          types: BILL_TYPES,
          primaryType: 'Bill',
          message: bill,
        });
      }

      setSignedBill({ bill, sig: signature });
      onBillCreated(bill, signature);
    } catch (err: any) {
      console.error('Failed to sign bill:', err);
      alert('Signature rejected or wallet error: ' + (err.shortMessage || err.message));
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-6 bg-[#FBFAF7] border border-[#11181A22] rounded-2xl shadow-xl p-6 font-sans">
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#11181A15]">
        <Store className="w-5 h-5 text-[#12574A]" />
        <div>
          <h2 className="font-display font-bold text-lg text-[#11181A]">Shop POS Terminal</h2>
          <p className="font-mono text-xs text-[#576266]">
            Create and sign verifiable bills with EIP-712 (Zero Gas)
          </p>
        </div>
      </div>

      {!signedBill ? (
        <form onSubmit={handleCreateAndSign} className="my-5 space-y-4">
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

          <button
            type="submit"
            disabled={isSigning}
            className="w-full bg-[#12574A] hover:bg-[#0C3F35] text-white py-3 px-4 rounded-xl font-mono text-xs uppercase tracking-wider font-bold transition flex items-center justify-center gap-2 mt-6"
          >
            {isSigning ? 'Requesting EIP-712 Signature...' : 'Sign Bill (0 Gas for Shop)'}
          </button>
        </form>
      ) : (
        <div className="my-6 text-center">
          <div className="p-4 bg-[#DBE7E1] border border-[#12574A33] rounded-xl inline-block mx-auto mb-4">
            <QRCodeSVG
              value={JSON.stringify({
                bill: signedBill.bill,
                sig: signedBill.sig,
              })}
              size={180}
              level="M"
            />
          </div>

          <h3 className="font-display font-bold text-lg text-[#11181A]">
            Bill Generated & Signed
          </h3>
          <p className="font-mono text-xs text-[#576266] mt-1">
            Show this QR code to the customer or click below to open payment screen.
          </p>

          <div className="p-3 bg-[#EFEEE8] rounded-lg border border-[#11181A15] text-left text-xs font-mono text-[#2F3B3F] my-4 space-y-1">
            <div><strong>Shop:</strong> {shopName}</div>
            <div><strong>Items:</strong> {memo}</div>
            <div><strong>Amount:</strong> ${amountStr} tUSD8</div>
            <div className="truncate"><strong>Sig:</strong> {signedBill.sig.slice(0, 24)}...</div>
          </div>

          <button
            onClick={() => setSignedBill(null)}
            className="w-full bg-[#11181A] text-white py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider font-semibold"
          >
            Create Another Bill
          </button>
        </div>
      )}
    </div>
  );
};
