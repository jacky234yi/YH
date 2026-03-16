import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { Wallet as WalletIcon, ArrowUpRight, ArrowDownLeft, CreditCard } from 'lucide-react';
import { format } from 'date-fns';

export default function Wallet() {
  const { user, setUser } = useStore();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [isRechargeModalOpen, setIsRechargeModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('image', file);

    setIsUploading(true);
    setError('');
    try {
      const response = await api('/upload', {
        method: 'POST',
        body: formData,
      });
      setProofUrl(response.url);
    } catch (err: any) {
      setError('图片上传失败: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const fetchTransactions = async () => {
    try {
      const data = await api('/transactions');
      setTransactions(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, []);

  useWebSocket((event, data) => {
    if (event === 'data_updated' && data.type === 'transaction') {
      fetchTransactions();
      api('/auth/me').then(setUser);
    }
  });

  const handleRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await api('/wallet/recharge', {
        method: 'POST',
        body: JSON.stringify({ amount: parseFloat(amount), proof_url: proofUrl }),
      });
      setAmount('');
      setProofUrl('');
      fetchTransactions();
      setSuccess('充值申请已提交，等待管理员审核。');
      setTimeout(() => {
        setIsRechargeModalOpen(false);
        setSuccess('');
      }, 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900">钱包与交易记录</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white opacity-10 rounded-full blur-xl"></div>
          <div className="absolute bottom-0 left-0 -mb-4 -ml-4 w-32 h-32 bg-white opacity-10 rounded-full blur-xl"></div>
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div className="flex items-center space-x-2 opacity-80">
              <WalletIcon className="w-6 h-6" />
              <span className="text-lg font-medium tracking-wide">可用余额</span>
            </div>
            <div className="mt-4">
              <span className="text-5xl font-extrabold tracking-tight">${user?.balance.toFixed(2)}</span>
            </div>
            <div className="mt-6">
              <button onClick={() => { setIsRechargeModalOpen(true); setError(''); setSuccess(''); }} className="bg-white text-indigo-600 px-6 py-2 rounded-full font-semibold hover:bg-indigo-50 transition-colors shadow-sm flex items-center space-x-2">
                <CreditCard className="w-4 h-4" />
                <span>充值</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-center items-center text-center">
          <div className="w-16 h-16 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center mb-4">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>
          </div>
          <h3 className="text-gray-500 font-medium">奖励积分</h3>
          <p className="text-4xl font-bold text-gray-900 mt-2">{user?.points}</p>
          <p className="text-sm text-gray-400 mt-2">每消费 $10 获得 1 积分</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900">交易记录</h3>
        </div>
        <div className="divide-y divide-gray-100">
          {transactions.map((tx) => (
            <div key={tx.id} className="p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
              <div className="flex items-center space-x-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${tx.type === 'recharge' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                  {tx.type === 'recharge' ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900 capitalize">{tx.type === 'recharge' ? '充值' : tx.type === 'payment' ? '支付' : '退款'}</p>
                  <p className="text-xs text-gray-500">{format(new Date(tx.created_at), 'yyyy-MM-dd HH:mm')}</p>
                  {tx.proof_url && <a href={tx.proof_url} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 hover:underline">查看凭证</a>}
                </div>
              </div>
              <div className="text-right">
                <p className={`text-sm font-bold ${tx.type === 'recharge' ? 'text-green-600' : 'text-gray-900'}`}>
                  {tx.type === 'recharge' ? '+' : '-'}${tx.amount.toFixed(2)}
                </p>
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium mt-1
                  ${tx.status === 'completed' || tx.status === 'approved' ? 'bg-green-100 text-green-800' : 
                    tx.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                  {tx.status === 'pending' ? '待处理' : tx.status === 'approved' ? '已通过' : tx.status === 'completed' ? '已完成' : '已拒绝'}
                </span>
              </div>
            </div>
          ))}
          {transactions.length === 0 && (
            <div className="p-6 text-center text-gray-500">暂无交易记录</div>
          )}
        </div>
      </div>

      {isRechargeModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900">钱包充值</h2>
              <button onClick={() => { setIsRechargeModalOpen(false); setError(''); setSuccess(''); }} className="text-gray-400 hover:text-gray-600">&times;</button>
            </div>
            <form onSubmit={handleRecharge} className="p-6 space-y-4">
              {error && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">
                  {error}
                </div>
              )}
              {success && (
                <div className="bg-green-50 text-green-600 p-3 rounded-lg text-sm">
                  {success}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">充值金额 ($)</label>
                <input type="number" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">支付凭证链接或上传 (截图)</label>
                <div className="flex space-x-2">
                  <input type="text" required value={proofUrl} onChange={e => setProofUrl(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="输入图片链接或上传" />
                  <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg border border-gray-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    {isUploading ? '上传中...' : '选择图片'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={isUploading} />
                  </label>
                </div>
                {proofUrl && (
                  <div className="mt-2">
                    <img src={proofUrl} alt="预览" className="h-20 w-20 object-cover rounded-lg border border-gray-200" />
                  </div>
                )}
              </div>
              <div className="pt-4">
                <button type="submit" disabled={isSubmitting || isUploading} className="w-full bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  {isSubmitting ? '提交中...' : '提交申请'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
