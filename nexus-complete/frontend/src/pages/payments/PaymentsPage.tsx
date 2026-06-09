import React, { useState, useEffect } from 'react';
import {
  Wallet, ArrowUpCircle, ArrowDownCircle, ArrowRightLeft,
  RefreshCw, TrendingUp, DollarSign, Clock, CheckCircle, XCircle
} from 'lucide-react';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { paymentApi, userApi } from '../../services/api';
import { Transaction, Wallet as WalletType, User } from '../../types';
import toast from 'react-hot-toast';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const statusColor: Record<string, 'success' | 'warning' | 'error' | 'default'> = {
  completed: 'success',
  pending: 'warning',
  failed: 'error',
  cancelled: 'default'
};

const typeIcon: Record<string, React.ReactNode> = {
  deposit: <ArrowDownCircle className="text-green-500" size={18} />,
  withdraw: <ArrowUpCircle className="text-red-500" size={18} />,
  transfer_sent: <ArrowRightLeft className="text-blue-500" size={18} />,
  transfer_received: <ArrowRightLeft className="text-purple-500" size={18} />,
};

export const PaymentsPage: React.FC = () => {
  const [wallet, setWallet] = useState<WalletType | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState<Record<string, { total: number; count: number }>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeModal, setActiveModal] = useState<'deposit' | 'withdraw' | 'transfer' | null>(null);
  const [amount, setAmount] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [walletRes, txnRes]: any[] = await Promise.all([
        paymentApi.getWallet(),
        paymentApi.getTransactions({ limit: '20' })
      ]);
      if (walletRes.success) setWallet(walletRes.data);
      if (txnRes.success) {
        setTransactions(txnRes.data);
        setStats(txnRes.stats || {});
      }
    } catch (err) {
      toast.error('Failed to load wallet data');
    } finally {
      setIsLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const [inv, ent]: any[] = await Promise.all([
        userApi.getInvestors(),
        userApi.getEntrepreneurs()
      ]);
      setUsers([...(inv.data || []), ...(ent.data || [])]);
    } catch {}
  };

  useEffect(() => {
    loadData();
    loadUsers();
  }, []);

  const handleDeposit = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt < 1) { toast.error('Minimum deposit is $1'); return; }
    setIsSubmitting(true);
    try {
      const res: any = await paymentApi.deposit(amt);
      if (!res.success) throw new Error(res.message);
      // In sandbox, auto-confirm (no Stripe.js needed for sandbox testing)
      const confirmRes: any = await paymentApi.confirmDeposit(res.data.paymentIntentId);
      if (confirmRes.success) {
        toast.success(`$${amt} deposited successfully!`);
        setActiveModal(null);
        setAmount('');
        await loadData();
      }
    } catch (err: any) {
      toast.error(err.message || 'Deposit failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt < 1) { toast.error('Enter a valid amount'); return; }
    if (wallet && amt > wallet.balance) { toast.error('Insufficient balance'); return; }
    setIsSubmitting(true);
    try {
      const res: any = await paymentApi.withdraw(amt);
      if (!res.success) throw new Error(res.message);
      toast.success(`$${amt} withdrawn successfully!`);
      setActiveModal(null);
      setAmount('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Withdrawal failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTransfer = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt < 0.01) { toast.error('Enter a valid amount'); return; }
    if (!transferTo) { toast.error('Select a recipient'); return; }
    if (wallet && amt > wallet.balance) { toast.error('Insufficient balance'); return; }
    setIsSubmitting(true);
    try {
      const res: any = await paymentApi.transfer(transferTo, amt, transferNote || undefined);
      if (!res.success) throw new Error(res.message);
      toast.success(`$${amt} transferred successfully!`);
      setActiveModal(null);
      setAmount('');
      setTransferTo('');
      setTransferNote('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Transfer failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Wallet & Payments</h1>
          <p className="text-gray-500 text-sm mt-1">Manage your funds and transactions (Stripe Sandbox)</p>
        </div>
        <button onClick={loadData} className="text-gray-400 hover:text-gray-600">
          <RefreshCw size={20} />
        </button>
      </div>

      {/* Wallet Card */}
      <div className="bg-gradient-to-br from-primary-600 to-primary-800 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex justify-between items-start mb-6">
          <div>
            <p className="text-primary-200 text-sm font-medium">Available Balance</p>
            <p className="text-4xl font-bold mt-1">{formatCurrency(wallet?.balance || 0)}</p>
            <p className="text-primary-300 text-xs mt-1">{wallet?.currency || 'USD'} · Sandbox Mode</p>
          </div>
          <Wallet size={40} className="text-primary-300" />
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setActiveModal('deposit')}
            className="flex-1 bg-white/20 hover:bg-white/30 text-white py-2.5 px-4 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2"
          >
            <ArrowDownCircle size={16} /> Deposit
          </button>
          <button
            onClick={() => setActiveModal('withdraw')}
            className="flex-1 bg-white/20 hover:bg-white/30 text-white py-2.5 px-4 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2"
          >
            <ArrowUpCircle size={16} /> Withdraw
          </button>
          <button
            onClick={() => setActiveModal('transfer')}
            className="flex-1 bg-white/20 hover:bg-white/30 text-white py-2.5 px-4 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2"
          >
            <ArrowRightLeft size={16} /> Transfer
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Deposited', key: 'deposit', icon: <ArrowDownCircle className="text-green-500" size={20} /> },
          { label: 'Total Withdrawn', key: 'withdraw', icon: <ArrowUpCircle className="text-red-500" size={20} /> },
          { label: 'Total Transferred', key: 'transfer_sent', icon: <ArrowRightLeft className="text-blue-500" size={20} /> }
        ].map(({ label, key, icon }) => (
          <Card key={key}>
            <CardBody className="p-4">
              <div className="flex items-center gap-3">
                {icon}
                <div>
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className="font-semibold text-gray-900">{formatCurrency(stats[key]?.total || 0)}</p>
                  <p className="text-xs text-gray-400">{stats[key]?.count || 0} transactions</p>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {/* Transaction History */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold text-gray-900">Transaction History</h2>
        </CardHeader>
        <CardBody className="p-0">
          {transactions.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <DollarSign size={40} className="mx-auto mb-3 opacity-30" />
              <p>No transactions yet. Make your first deposit!</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {transactions.map((txn) => (
                <div key={txn._id || txn.id} className="flex items-center gap-4 p-4 hover:bg-gray-50">
                  <div className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100">
                    {typeIcon[txn.type]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {txn.description || txn.type.replace('_', ' ')}
                    </p>
                    <p className="text-xs text-gray-400">
                      {txn.fromUser && `From: ${(txn.fromUser as any).name}`}
                      {txn.toUser && txn.type === 'transfer_sent' && ` → ${(txn.toUser as any).name}`}
                      {' · '}{new Date(txn.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-semibold text-sm ${
                      ['deposit', 'transfer_received'].includes(txn.type) ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {['deposit', 'transfer_received'].includes(txn.type) ? '+' : '-'}
                      {formatCurrency(txn.amount)}
                    </p>
                    <Badge variant={statusColor[txn.status] || 'default'} size="sm">{txn.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Modals */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4">
            <h2 className="text-xl font-bold text-gray-900 mb-4 capitalize">
              {activeModal === 'deposit' ? '💰 Deposit Funds' :
               activeModal === 'withdraw' ? '💸 Withdraw Funds' :
               '🔄 Transfer Funds'}
            </h2>

            {activeModal === 'transfer' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Recipient</label>
                <select
                  value={transferTo}
                  onChange={e => setTransferTo(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Select user...</option>
                  {users.map(u => (
                    <option key={u._id || u.id} value={u._id || u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (USD)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">$</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-8 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
              {wallet && (
                <p className="text-xs text-gray-400 mt-1">
                  Balance: {formatCurrency(wallet.balance)}
                </p>
              )}
            </div>

            {activeModal === 'transfer' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Note (optional)</label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={e => setTransferNote(e.target.value)}
                  placeholder="Investment payment, etc."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
            )}

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => { setActiveModal(null); setAmount(''); }}
                className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={
                  activeModal === 'deposit' ? handleDeposit :
                  activeModal === 'withdraw' ? handleWithdraw :
                  handleTransfer
                }
                disabled={isSubmitting}
                className="flex-1 bg-primary-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-primary-700 transition disabled:opacity-50"
              >
                {isSubmitting ? 'Processing...' : 'Confirm'}
              </button>
            </div>

            <p className="text-xs text-center text-gray-400 mt-3">
              🔒 Stripe Sandbox · No real money is charged
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
