import React, { useState } from 'react';
import { PayScreen } from './screens/Pay';
import { MerchantScreen } from './screens/Merchant';
import { ReceiptScreen } from './screens/Receipt';
import { type BillStruct } from './lib/bill';
import { type Hex } from 'viem';
import { CreditCard, Store, ShieldCheck, Terminal } from 'lucide-react';

export const App: React.FC = () => {
  const getInitialTab = () => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('tab');
      if (param === 'merchant' || param === 'verify' || param === 'pay') {
        return param;
      }
    }
    return 'pay';
  };

  const [activeTab, setActiveTab] = useState<'pay' | 'merchant' | 'verify'>(getInitialTab());
  const [activeBill, setActiveBill] = useState<BillStruct | null>(null);
  const [activeSig, setActiveSig] = useState<Hex | null>(null);

  const handleBillCreated = (bill: BillStruct, sig: Hex) => {
    setActiveBill(bill);
    setActiveSig(sig);
    setActiveTab('pay'); // Switch to customer screen with generated bill
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="border-b border-[#11181A15] bg-[#FBFAF7]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 bg-[#9A2A24] rotate-45 inline-block"></span>
            <h1 className="font-display font-bold text-xl text-[#11181A] tracking-tight">
              Dukaan Pay
            </h1>
            <span className="hidden sm:inline font-mono text-[11px] text-[#576266] border-l border-[#11181A22] pl-2">
              QDay Aevum Testnet #1
            </span>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex space-x-1 bg-[#EFEEE8] p-1 rounded-xl border border-[#11181A15]">
            <button
              onClick={() => setActiveTab('pay')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition ${
                activeTab === 'pay'
                  ? 'bg-white text-[#11181A] shadow-sm font-semibold'
                  : 'text-[#576266] hover:text-[#11181A]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Customer Pay
            </button>
            <button
              onClick={() => setActiveTab('merchant')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition ${
                activeTab === 'merchant'
                  ? 'bg-white text-[#11181A] shadow-sm font-semibold'
                  : 'text-[#576266] hover:text-[#11181A]'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Shop POS
            </button>
            <button
              onClick={() => setActiveTab('verify')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition ${
                activeTab === 'verify'
                  ? 'bg-white text-[#11181A] shadow-sm font-semibold'
                  : 'text-[#576266] hover:text-[#11181A]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Verify Proof
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6">
        {activeTab === 'pay' && (
          <PayScreen initialBill={activeBill} initialSignature={activeSig} />
        )}
        {activeTab === 'merchant' && (
          <MerchantScreen onBillCreated={handleBillCreated} />
        )}
        {activeTab === 'verify' && <ReceiptScreen />}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#11181A15] bg-[#FBFAF7] py-4 text-center text-xs font-mono text-[#576266]">
        <p>
          Dukaan Pay · QDay Aevum Testnet (Chain ID 44005) · Stablecoin: tUSD8 (6 decimals)
        </p>
      </footer>
    </div>
  );
};
export default App;
