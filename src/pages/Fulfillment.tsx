import { useEffect, useState, useRef, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { Package, Truck, BellRing, Download, List, Grid, Paperclip } from 'lucide-react';
import { format } from 'date-fns';

export default function Fulfillment() {
  const { user } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [newOrderIds, setNewOrderIds] = useState<Set<number>>(new Set());
  const [shippingModal, setShippingModal] = useState<{ isOpen: boolean; orderId: number | null; tracking: string }>({ isOpen: false, orderId: null, tracking: '' });
  const [viewMode, setViewMode] = useState<'orders' | 'summary'>('orders');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Create audio element for notifications
    audioRef.current = new Audio('https://actions.google.com/sounds/v1/alarms/beep_short.ogg');
  }, []);

  const fetchOrders = async () => {
    try {
      const data = await api('/orders');
      // Only show paid orders that need fulfillment
      setOrders(data.filter((o: any) => o.status === 'paid'));
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useWebSocket((event, data) => {
    if (event === 'order_paid' || event === 'data_updated') {
      fetchOrders();
      if (event === 'order_paid') {
        setNewOrderIds(prev => new Set(prev).add(data.orderId));
        // Play sound
        if (audioRef.current) {
          audioRef.current.play().catch(e => console.log('Audio play failed:', e));
        }
      }
    }
  });

  const handleShip = async (id: number, tracking: string) => {
    if (!tracking) return;

    try {
      await api(`/orders/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'shipped', shipping_info: tracking }),
      });
      setNewOrderIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      fetchOrders();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const clearHighlight = (id: number) => {
    setNewOrderIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const aggregatedItems = useMemo(() => {
    const map = new Map<string, any>();
    orders.forEach(order => {
      order.items.forEach((item: any) => {
        const key = `${item.product_id}-${item.sku_id}`;
        if (map.has(key)) {
          map.get(key).quantity += item.quantity;
        } else {
          map.set(key, { ...item });
        }
      });
    });
    return Array.from(map.values());
  }, [orders]);

  const exportToCSV = () => {
    const headers = ['商品名称', '尺码', '汇总数量'];
    const rows = aggregatedItems.map(item => [
      `"${item.name.replace(/"/g, '""')}"`,
      item.size,
      item.quantity
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `配货汇总单_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center space-x-2">
          <Package className="w-6 h-6 text-indigo-600" />
          <span>配货台 (Fulfillment Station)</span>
        </h1>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 text-sm text-gray-500">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span>实时同步中</span>
          </div>
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('orders')}
              className={`flex items-center space-x-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'orders' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <Grid className="w-4 h-4" />
              <span>按订单</span>
            </button>
            <button
              onClick={() => setViewMode('summary')}
              className={`flex items-center space-x-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'summary' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <List className="w-4 h-4" />
              <span>按商品汇总</span>
            </button>
          </div>
          <button
            onClick={exportToCSV}
            className="flex items-center space-x-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-lg hover:bg-indigo-100 transition-colors text-sm font-medium print:hidden"
          >
            <Download className="w-4 h-4" />
            <span>导出CSV</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center space-x-2 bg-gray-100 text-gray-600 px-4 py-2 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium print:hidden"
          >
            <Package className="w-4 h-4" />
            <span>打印清单</span>
          </button>
        </div>
      </div>

      {viewMode === 'summary' ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-sm text-gray-500">
                <th className="px-6 py-4 font-medium">商品名称</th>
                <th className="px-6 py-4 font-medium">尺码</th>
                <th className="px-6 py-4 font-medium text-right">汇总数量</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {aggregatedItems.map((item, index) => (
                <tr key={index} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-medium text-gray-900">{item.name}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                      {item.size}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="text-lg font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg">
                      * {item.quantity}
                    </span>
                  </td>
                </tr>
              ))}
              {aggregatedItems.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-6 py-12 text-center text-gray-500">
                    <Package className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                    <p className="text-lg font-medium">暂无待配货商品</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {orders.map((order) => {
          const isNew = newOrderIds.has(order.id);
          return (
            <div 
              key={order.id} 
              className={`bg-white rounded-xl shadow-sm border-2 transition-all duration-300 overflow-hidden flex flex-col
                ${isNew ? 'border-yellow-400 shadow-yellow-100 ring-4 ring-yellow-50' : 'border-gray-100 hover:border-indigo-100 hover:shadow-md'}`}
              onMouseEnter={() => isNew && clearHighlight(order.id)}
            >
              <div className={`px-4 py-3 border-b flex justify-between items-center ${isNew ? 'bg-yellow-50' : 'bg-gray-50'}`}>
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-gray-900">#{order.id}</span>
                  {isNew && (
                    <span className="flex items-center space-x-1 text-xs font-bold text-yellow-700 bg-yellow-200 px-2 py-0.5 rounded-full animate-pulse">
                      <BellRing className="w-3 h-3" />
                      <span>新订单</span>
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-500">
                  {format(new Date(order.created_at), 'MM-dd HH:mm')}
                </span>
              </div>
              
              <div className="p-4 flex-grow">
                <ul className="space-y-3">
                  {order.items.map((item: any) => (
                    <li key={item.id} className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-medium text-gray-900 line-clamp-2">{item.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">尺码: {item.size}</p>
                      </div>
                      <span className="text-sm font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded">
                        x{item.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
                {order.attachment_url && (
                  <div className="mt-4 pt-3 border-t border-gray-100">
                    <a href={order.attachment_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-xs text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2 py-1.5 rounded w-full justify-center">
                      <Paperclip className="w-3.5 h-3.5 mr-1.5" /> 查看平台订单附件 (PO/SKU)
                    </a>
                  </div>
                )}
              </div>
              
              <div className="p-4 border-t border-gray-100 bg-gray-50 mt-auto">
                <button 
                  onClick={() => setShippingModal({ isOpen: true, orderId: order.id, tracking: '' })}
                  className="w-full flex items-center justify-center space-x-2 bg-indigo-600 text-white px-4 py-2.5 rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm"
                >
                  <Truck className="w-4 h-4" />
                  <span>发货 (Ship)</span>
                </button>
              </div>
            </div>
          );
        })}
        
        {orders.length === 0 && (
          <div className="col-span-full py-20 flex flex-col items-center justify-center text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
            <Package className="w-12 h-12 mb-3 text-gray-300" />
            <p className="text-lg font-medium text-gray-500">暂无待配货订单</p>
            <p className="text-sm mt-1">新订单将在此处实时显示</p>
          </div>
        )}
      </div>
      )}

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
                    handleShip(shippingModal.orderId, shippingModal.tracking);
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
    </div>
  );
}
