import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { Package, Truck, CheckCircle, XCircle, Clock, Paperclip, MessageCircle } from 'lucide-react';
import { format } from 'date-fns';

export default function Orders() {
  const { user, setUser } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [shippingModal, setShippingModal] = useState<{ isOpen: boolean; orderId: number | null; tracking: string }>({ isOpen: false, orderId: null, tracking: '' });
  const [queryModal, setQueryModal] = useState<{ isOpen: boolean; orderId: number | null; content: string }>({ isOpen: false, orderId: null, content: '' });

  const fetchOrders = async () => {
    try {
      const data = await api('/orders');
      setOrders(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useWebSocket((event, data) => {
    if (event === 'data_updated' && data.type === 'order') {
      fetchOrders();
    }
    if (event === 'new_order' && (user?.role === 'admin' || user?.role === 'supplier')) {
      fetchOrders();
    }
  });

  const handleStatusChange = async (id: number, status: string, shipping_info?: string) => {
    try {
      await api(`/orders/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, shipping_info }),
      });
      fetchOrders();
      if (status === 'paid') {
        const me = await api('/auth/me');
        setUser(me);
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleQuerySubmit = async () => {
    if (!queryModal.orderId || !queryModal.content.trim()) return;
    try {
      await api(`/orders/${queryModal.orderId}/queries`, {
        method: 'POST',
        body: JSON.stringify({ content: queryModal.content }),
      });
      setQueryModal({ isOpen: false, orderId: null, content: '' });
      alert('订单疑问已发送给供应商/工厂');
    } catch (e: any) {
      alert(e.message);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <Clock className="w-5 h-5 text-yellow-500" />;
      case 'paid': return <Package className="w-5 h-5 text-blue-500" />;
      case 'shipped': return <Truck className="w-5 h-5 text-indigo-500" />;
      case 'completed': return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'cancelled': return <XCircle className="w-5 h-5 text-red-500" />;
      default: return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'paid': return 'bg-blue-100 text-blue-800';
      case 'shipped': return 'bg-indigo-100 text-indigo-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">订单列表</h1>

      <div className="bg-white shadow-sm rounded-xl overflow-hidden border border-gray-200">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">订单号</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">日期</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">商品</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">总计</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">#{order.id}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {format(new Date(order.created_at), 'yyyy-MM-dd HH:mm')}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    <ul className="list-disc list-inside">
                      {order.items.map((item: any) => (
                        <li key={item.id}>{item.name} (尺码: {item.size}) x {item.quantity}</li>
                      ))}
                    </ul>
                    {order.attachment_url && (
                      <div className="mt-2">
                        <a href={order.attachment_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-xs text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2 py-1 rounded">
                          <Paperclip className="w-3 h-3 mr-1" /> 平台订单附件
                        </a>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    ${order.total_amount.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(order.status)}
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(order.status)}`}>
                        {order.status === 'pending' ? '待支付' : order.status === 'paid' ? '已支付' : order.status === 'shipped' ? '已发货' : order.status === 'completed' ? '已完成' : '已取消'}
                      </span>
                    </div>
                    {order.shipping_info && (
                      <div className="text-xs text-gray-500 mt-1">物流追踪: {order.shipping_info}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    {user?.role === 'seller' && order.status === 'pending' && (
                      <>
                        <button onClick={() => handleStatusChange(order.id, 'paid')} className="text-indigo-600 hover:text-indigo-900 bg-indigo-50 px-3 py-1 rounded-md">立即支付</button>
                        <button onClick={() => handleStatusChange(order.id, 'cancelled')} className="text-red-600 hover:text-red-900 bg-red-50 px-3 py-1 rounded-md">取消订单</button>
                      </>
                    )}
                    {user?.role === 'seller' && order.status === 'shipped' && (
                      <button onClick={() => handleStatusChange(order.id, 'completed')} className="text-green-600 hover:text-green-900 bg-green-50 px-3 py-1 rounded-md">确认收货</button>
                    )}
                    {user?.role === 'seller' && (
                      <button onClick={() => setQueryModal({ isOpen: true, orderId: order.id, content: '' })} className="text-yellow-600 hover:text-yellow-900 bg-yellow-50 px-3 py-1 rounded-md flex items-center gap-1 inline-flex">
                        <MessageCircle className="w-3 h-3" /> 订单疑问
                      </button>
                    )}
                    {(user?.role === 'admin' || user?.role === 'supplier' || user?.role === 'factory') && order.status === 'paid' && (
                      <button onClick={() => {
                        setShippingModal({ isOpen: true, orderId: order.id, tracking: '' });
                      }} className="text-indigo-600 hover:text-indigo-900 bg-indigo-50 px-3 py-1 rounded-md">发货</button>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">暂无订单</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {shippingModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">请输入物流追踪号</h3>
            <input
              type="text"
              value={shippingModal.tracking}
              onChange={(e) => setShippingModal({ ...shippingModal, tracking: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4"
              placeholder="例如：SF123456789"
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShippingModal({ isOpen: false, orderId: null, tracking: '' })}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={() => {
                  if (shippingModal.tracking && shippingModal.orderId) {
                    handleStatusChange(shippingModal.orderId, 'shipped', shippingModal.tracking);
                    setShippingModal({ isOpen: false, orderId: null, tracking: '' });
                  }
                }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                确认发货
              </button>
            </div>
          </div>
        </div>
      )}

      {queryModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">发送订单疑问</h3>
            <textarea
              value={queryModal.content}
              onChange={(e) => setQueryModal({ ...queryModal, content: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4 h-32 resize-none"
              placeholder="请输入您的疑问内容..."
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setQueryModal({ isOpen: false, orderId: null, content: '' })}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={handleQuerySubmit}
                disabled={!queryModal.content.trim()}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
