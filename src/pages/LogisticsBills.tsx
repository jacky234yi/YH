import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { FileText, ExternalLink, CheckCircle, Clock, MessageCircle } from 'lucide-react';
import { format } from 'date-fns';

export default function LogisticsBills() {
  const { user, setUser } = useStore();
  const [bills, setBills] = useState<any[]>([]);
  const [buyers, setBuyers] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [selectedBuyer, setSelectedBuyer] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  const [queryModal, setQueryModal] = useState<{ isOpen: boolean; orderId: string; content: string }>({ isOpen: false, orderId: '', content: '' });

  const fetchBills = async () => {
    try {
      const data = await api('/logistics-bills');
      setBills(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchBuyers = async () => {
    if (user?.role !== 'factory' && user?.role !== 'supplier') return;
    try {
      const data = await api('/factory/buyers');
      setBuyers(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchBills();
    fetchBuyers();
  }, [user]);

  useWebSocket((event, data) => {
    if (event === 'logistics_bill_created' || (event === 'data_updated' && data.type === 'logistics_bill')) {
      fetchBills();
      api('/auth/me').then(setUser);
    }
  });

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('image', file);

    setIsUploading(true);
    try {
      const response = await api('/upload', {
        method: 'POST',
        body: formData,
      });
      setDocumentUrl(response.url);
    } catch (error: any) {
      alert('文档上传失败: ' + error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api('/logistics-bills', {
        method: 'POST',
        body: JSON.stringify({ buyer_id: selectedBuyer, amount: parseFloat(amount), document_url: documentUrl }),
      });
      setIsModalOpen(false);
      setAmount('');
      setDocumentUrl('');
      setSelectedBuyer('');
      fetchBills();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePay = async (billId: number) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api(`/logistics-bills/${billId}/pay`, { method: 'POST' });
      fetchBills();
      api('/auth/me').then(setUser);
      setSuccessMsg('支付成功');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (e: any) {
      setErrorMsg(e.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  const handleQuerySubmit = async () => {
    if (!queryModal.orderId.trim() || !queryModal.content.trim()) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api(`/orders/${queryModal.orderId}/queries`, {
        method: 'POST',
        body: JSON.stringify({ content: queryModal.content }),
      });
      setQueryModal({ isOpen: false, orderId: '', content: '' });
      setSuccessMsg('订单疑问已发送给供应商/工厂');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (e: any) {
      setErrorMsg(e.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  const isSender = user?.role === 'factory' || user?.role === 'supplier';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <FileText className="w-6 h-6 text-indigo-600" />
          物流费用对账
        </h1>
        {isSender && (
          <button onClick={() => setIsModalOpen(true)} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm">
            发送物流账单
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-50 text-red-600 p-4 rounded-lg text-sm font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-green-50 text-green-600 p-4 rounded-lg text-sm font-medium">
          {successMsg}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="p-4 text-sm font-semibold text-gray-900">账单ID</th>
                <th className="p-4 text-sm font-semibold text-gray-900">创建时间</th>
                <th className="p-4 text-sm font-semibold text-gray-900">{isSender ? '客户' : '发送方'}</th>
                <th className="p-4 text-sm font-semibold text-gray-900">金额</th>
                <th className="p-4 text-sm font-semibold text-gray-900">对账明细文档</th>
                <th className="p-4 text-sm font-semibold text-gray-900">状态</th>
                {!isSender && <th className="p-4 text-sm font-semibold text-gray-900">操作</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {bills.map((bill) => (
                <tr key={bill.id} className="hover:bg-gray-50 transition-colors">
                  <td className="p-4 text-sm text-gray-900">#{bill.id}</td>
                  <td className="p-4 text-sm text-gray-600">{format(new Date(bill.created_at), 'yyyy-MM-dd HH:mm')}</td>
                  <td className="p-4 text-sm text-gray-900 font-medium">{isSender ? bill.buyer_name : bill.sender_name}</td>
                  <td className="p-4 text-sm font-bold text-indigo-600">${bill.amount.toFixed(2)}</td>
                  <td className="p-4 text-sm text-gray-600">
                    {bill.document_url ? (
                      <a href={bill.document_url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                        查看文档 <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-gray-400">无文档</span>
                    )}
                  </td>
                  <td className="p-4 text-sm">
                    {bill.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        <Clock className="w-3 h-3" /> 待支付
                      </span>
                    ) : bill.status === 'auto_paid' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        <CheckCircle className="w-3 h-3" /> 系统代扣
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        <CheckCircle className="w-3 h-3" /> 已支付
                      </span>
                    )}
                  </td>
                  {!isSender && (
                    <td className="p-4 text-sm space-x-2">
                      {bill.status === 'pending' && (
                        <button onClick={() => handlePay(bill.id)} className="text-indigo-600 hover:text-indigo-900 font-medium bg-indigo-50 px-3 py-1 rounded-md">
                          余额支付
                        </button>
                      )}
                      <button onClick={() => setQueryModal({ isOpen: true, orderId: '', content: '' })} className="text-yellow-600 hover:text-yellow-900 font-medium bg-yellow-50 px-3 py-1 rounded-md flex items-center gap-1 inline-flex">
                        <MessageCircle className="w-3 h-3" /> 订单疑问
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {bills.length === 0 && (
                <tr>
                  <td colSpan={isSender ? 6 : 7} className="p-8 text-center text-gray-500">暂无物流账单</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900">发送物流账单</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">&times;</button>
            </div>
            <form onSubmit={handleCreateBill} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">选择客户</label>
                <select required value={selectedBuyer} onChange={e => setSelectedBuyer(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none">
                  <option value="">请选择客户</option>
                  {buyers.map(b => (
                    <option key={b.id} value={b.id}>{b.username}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">物流费用总金额 ($)</label>
                <input type="number" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">对账明细文档 (链接或上传)</label>
                <div className="flex space-x-2">
                  <input type="text" value={documentUrl} onChange={e => setDocumentUrl(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="输入链接或上传" />
                  <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg border border-gray-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    {isUploading ? '上传中...' : '选择文件'}
                    <input type="file" className="hidden" onChange={handleDocumentUpload} disabled={isUploading} />
                  </label>
                </div>
              </div>
              <div className="pt-4">
                <button type="submit" disabled={isSubmitting || isUploading} className="w-full bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  {isSubmitting ? '发送中...' : '发送账单'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {queryModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <h3 className="text-lg font-bold mb-4 p-6 border-b border-gray-100">发送订单疑问</h3>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">关联订单ID</label>
                <input
                  type="number"
                  value={queryModal.orderId}
                  onChange={(e) => setQueryModal({ ...queryModal, orderId: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2"
                  placeholder="请输入订单ID"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">疑问内容</label>
                <textarea
                  value={queryModal.content}
                  onChange={(e) => setQueryModal({ ...queryModal, content: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 h-32 resize-none"
                  placeholder="请输入您的疑问内容..."
                />
              </div>
              <div className="flex justify-end space-x-3 pt-2">
                <button
                  onClick={() => setQueryModal({ isOpen: false, orderId: '', content: '' })}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  取消
                </button>
                <button
                  onClick={handleQuerySubmit}
                  disabled={!queryModal.orderId.trim() || !queryModal.content.trim()}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  发送
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
