import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { MessageCircle, Clock, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';

export default function OrderQueries() {
  const { user, setUser } = useStore();
  const [queries, setQueries] = useState<any[]>([]);
  const [replyModal, setReplyModal] = useState<{ isOpen: boolean; queryId: number | null; content: string }>({ isOpen: false, queryId: null, content: '' });

  const fetchQueries = async () => {
    try {
      const data = await api('/order-queries');
      setQueries(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchQueries();
  }, [user]);

  useWebSocket((event, data) => {
    if (event === 'order_query_created' || (event === 'data_updated' && data.type === 'order_query')) {
      fetchQueries();
    }
  });

  const handleReplySubmit = async () => {
    if (!replyModal.queryId || !replyModal.content.trim()) return;
    try {
      await api(`/order-queries/${replyModal.queryId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply: replyModal.content }),
      });
      setReplyModal({ isOpen: false, queryId: null, content: '' });
      alert('回复已发送');
      fetchQueries();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleResolve = async (queryId: number) => {
    try {
      await api(`/order-queries/${queryId}/resolve`, {
        method: 'POST',
      });
      alert('已标记为已处理');
      fetchQueries();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const isSender = user?.role === 'seller';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <MessageCircle className="w-6 h-6 text-indigo-600" />
          订单疑问通知
        </h1>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="p-4 text-sm font-semibold text-gray-900">疑问ID</th>
                <th className="p-4 text-sm font-semibold text-gray-900">订单ID</th>
                <th className="p-4 text-sm font-semibold text-gray-900">发起时间</th>
                <th className="p-4 text-sm font-semibold text-gray-900">{isSender ? '接收方' : '发起方'}</th>
                <th className="p-4 text-sm font-semibold text-gray-900">疑问内容</th>
                <th className="p-4 text-sm font-semibold text-gray-900">回复内容</th>
                <th className="p-4 text-sm font-semibold text-gray-900">状态</th>
                {!isSender && <th className="p-4 text-sm font-semibold text-gray-900">操作</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {queries.map((query) => (
                <tr key={query.id} className="hover:bg-gray-50 transition-colors">
                  <td className="p-4 text-sm text-gray-900">#{query.id}</td>
                  <td className="p-4 text-sm text-indigo-600 font-medium">#{query.order_id}</td>
                  <td className="p-4 text-sm text-gray-600">{format(new Date(query.created_at), 'yyyy-MM-dd HH:mm')}</td>
                  <td className="p-4 text-sm text-gray-900 font-medium">{isSender ? '工厂/供应商' : query.buyer_name}</td>
                  <td className="p-4 text-sm text-gray-600 max-w-xs truncate" title={query.content}>{query.content}</td>
                  <td className="p-4 text-sm text-gray-600 max-w-xs truncate" title={query.reply || '暂无回复'}>
                    {query.reply ? <span className="text-indigo-600">{query.reply}</span> : <span className="text-gray-400">暂无回复</span>}
                  </td>
                  <td className="p-4 text-sm">
                    {query.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        <Clock className="w-3 h-3" /> 待处理
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        <CheckCircle className="w-3 h-3" /> 已解决
                      </span>
                    )}
                  </td>
                  {!isSender && (
                    <td className="p-4 text-sm space-x-2">
                      {query.status === 'pending' && (
                        <>
                          <button onClick={() => setReplyModal({ isOpen: true, queryId: query.id, content: query.reply || '' })} className="text-indigo-600 hover:text-indigo-900 font-medium">
                            回复
                          </button>
                          <button onClick={() => handleResolve(query.id)} className="text-green-600 hover:text-green-900 font-medium">
                            已处理
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {queries.length === 0 && (
                <tr>
                  <td colSpan={isSender ? 7 : 8} className="p-8 text-center text-gray-500">暂无订单疑问</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {replyModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">回复订单疑问</h3>
            <textarea
              value={replyModal.content}
              onChange={(e) => setReplyModal({ ...replyModal, content: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4 h-32 resize-none"
              placeholder="请输入您的回复内容..."
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setReplyModal({ isOpen: false, queryId: null, content: '' })}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={handleReplySubmit}
                disabled={!replyModal.content.trim()}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                发送回复
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
