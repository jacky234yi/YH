import { Outlet, Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { LogOut, Package, ShoppingCart, Users, Wallet, Star, Bell, AlertTriangle, User, TrendingUp, FileText, MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';

export default function Layout() {
  const { user, logout } = useStore();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<string[]>([]);
  const [inventoryAlerts, setInventoryAlerts] = useState<any[]>([]);

  useWebSocket((event, data) => {
    if (event === 'inventory_low') {
      const isRelevant = user?.role === 'admin' || 
                         user?.role === 'seller' || 
                         (user?.role === 'supplier' && user.id === data.supplierId) || 
                         (user?.role === 'factory' && user.id === data.factoryId);
                         
      if (!isRelevant) return;

      // Add to notifications for admin/supplier/factory
      if (user?.role === 'admin' || user?.role === 'supplier' || user?.role === 'factory') {
        setNotifications(prev => [`产品 ${data.productName} 库存不足 (尺码: ${data.size})`, ...prev]);
      }
      // Add to blocking alerts for everyone relevant
      setInventoryAlerts(prev => {
        // Prevent duplicate alerts for the same product and size
        if (prev.some(a => a.productId === data.productId && a.size === data.size)) {
          return prev;
        }
        return [...prev, data];
      });
    }
    if (event === 'new_order' && (user?.role === 'admin' || user?.role === 'supplier' || user?.role === 'factory')) {
      setNotifications(prev => [`收到新订单！单号: ${data.orderId}`, ...prev]);
    }
    if (event === 'recharge_request' && user?.role === 'admin') {
      setNotifications(prev => [`用户 ${data.userId} 提交了 $${data.amount} 的充值申请`, ...prev]);
    }
  });

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const dismissAlert = (index: number) => {
    setInventoryAlerts(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Global Blocking Inventory Alerts */}
      {inventoryAlerts.length > 0 && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-red-500 p-6 text-center">
              <AlertTriangle className="w-16 h-16 text-white mx-auto mb-2 animate-bounce" />
              <h2 className="text-2xl font-bold text-white">库存紧张预警</h2>
            </div>
            <div className="p-6 text-center space-y-4">
              <p className="text-gray-600 text-lg">
                商品 <span className="font-bold text-gray-900">{inventoryAlerts[0].productName}</span> 的库存已不足！
              </p>
              <div className="bg-red-50 rounded-lg p-4 inline-block">
                <p className="text-red-800 font-medium text-lg">
                  尺码: {inventoryAlerts[0].size} <br/>
                  剩余库存: <span className="text-2xl font-bold">{inventoryAlerts[0].stock}</span>
                </p>
              </div>
              <p className="text-sm text-gray-500">请及时补充库存或调整销售策略。</p>
              <button 
                onClick={() => dismissAlert(0)}
                className="w-full mt-4 bg-red-600 text-white py-3 rounded-xl font-bold text-lg hover:bg-red-700 transition-colors shadow-md hover:shadow-lg"
              >
                我知道了 (Dismiss)
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="bg-indigo-600 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center">
              <Link to="/" className="text-xl font-bold tracking-tight">牛仔跨境B2B</Link>
            </div>
            {user && (
              <div className="flex items-center space-x-4">
                <div className="relative group">
                  <Bell className="w-5 h-5 cursor-pointer" />
                  {notifications.length > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-xs rounded-full w-4 h-4 flex items-center justify-center">
                      {notifications.length}
                    </span>
                  )}
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-md shadow-lg hidden group-hover:block z-50">
                    <div className="p-2">
                      {notifications.length === 0 ? (
                        <p className="text-sm text-gray-500 text-center">暂无新通知</p>
                      ) : (
                        notifications.slice(0, 5).map((n, i) => (
                          <div key={i} className="text-sm text-gray-700 p-2 border-b last:border-0">{n}</div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-sm">
                  <Link to="/profile" className="hover:text-indigo-200 transition-colors">
                    <span className="font-medium">{user.username}</span> ({user.role})
                  </Link>
                </div>
                <div className="flex items-center space-x-2 text-sm bg-indigo-700 px-3 py-1 rounded-full">
                  <Wallet className="w-4 h-4" />
                  <span>${user.balance.toFixed(2)}</span>
                </div>
                <div className="flex items-center space-x-2 text-sm bg-indigo-700 px-3 py-1 rounded-full">
                  <Star className="w-4 h-4 text-yellow-400" />
                  <span>{user.points} pts</span>
                </div>
                <button onClick={handleLogout} className="p-2 hover:bg-indigo-700 rounded-full transition-colors">
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {user && (
          <aside className="w-64 bg-white shadow-sm my-6 rounded-xl overflow-hidden flex-shrink-0">
            <nav className="p-4 space-y-1">
              <Link to="/" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <Package className="w-5 h-5" />
                <span className="font-medium">产品管理</span>
              </Link>
              <Link to="/orders" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <ShoppingCart className="w-5 h-5" />
                <span className="font-medium">订单管理</span>
              </Link>
              {(user.role === 'factory' || user.role === 'supplier') && (
                <Link to="/fulfillment" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                  <Package className="w-5 h-5" />
                  <span className="font-medium">配货台</span>
                </Link>
              )}
              <Link to="/wallet" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <Wallet className="w-5 h-5" />
                <span className="font-medium">我的钱包</span>
              </Link>
              <Link to="/profile" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <User className="w-5 h-5" />
                <span className="font-medium">个人中心</span>
              </Link>
              <Link to="/statistics" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <TrendingUp className="w-5 h-5" />
                <span className="font-medium">数据统计</span>
              </Link>
              <Link to="/logistics-bills" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <FileText className="w-5 h-5" />
                <span className="font-medium">物流对账</span>
              </Link>
              <Link to="/order-queries" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                <MessageCircle className="w-5 h-5" />
                <span className="font-medium">订单疑问</span>
              </Link>
              {(user.role === 'admin' || user.role === 'factory') && (
                <Link to="/users" className="flex items-center space-x-3 px-4 py-3 text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors">
                  <Users className="w-5 h-5" />
                  <span className="font-medium">{user.role === 'admin' ? '用户与充值审核' : '我的供应商'}</span>
                </Link>
              )}
            </nav>
          </aside>
        )}
        
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
