import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { Users as UsersIcon, CheckCircle, XCircle, UserPlus } from 'lucide-react';
import { format } from 'date-fns';

export default function Users() {
  const { user } = useStore();
  const [users, setUsers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'seller' });

  const fetchData = async () => {
    try {
      const usersData = await api('/users');
      setUsers(usersData);
      
      if (user?.role === 'admin') {
        const txData = await api('/transactions');
        setTransactions(txData.filter((t: any) => t.type === 'recharge' && t.status === 'pending'));
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useWebSocket((event, data) => {
    if (event === 'recharge_request' && user?.role === 'admin') {
      fetchData();
    }
  });

  const handleRechargeStatus = async (id: number, status: string) => {
    try {
      await api(`/transactions/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      fetchData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setIsCreateModalOpen(false);
      setNewUser({ username: '', password: '', role: user?.role === 'factory' ? 'supplier' : 'seller' });
      fetchData();
      alert('用户已创建');
    } catch (e: any) {
      alert(e.message);
    }
  };

  return (
    <div className="space-y-8">
      {user?.role === 'admin' && transactions.length > 0 && (
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center space-x-2">
            <span className="bg-red-100 text-red-600 px-2 py-1 rounded-full text-xs">{transactions.length}</span>
            <span>待处理充值</span>
          </h2>
          <div className="bg-white shadow-sm rounded-xl border border-gray-200 overflow-hidden">
            <ul className="divide-y divide-gray-100">
              {transactions.map(tx => (
                <li key={tx.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                  <div>
                    <p className="font-medium text-gray-900">{tx.username} 申请充值 <span className="text-green-600 font-bold">${tx.amount}</span></p>
                    <p className="text-sm text-gray-500">{format(new Date(tx.created_at), 'yyyy-MM-dd HH:mm')}</p>
                    {tx.proof_url && <a href={tx.proof_url} target="_blank" rel="noreferrer" className="text-sm text-indigo-600 hover:underline">查看凭证</a>}
                  </div>
                  <div className="flex space-x-2">
                    <button onClick={() => handleRechargeStatus(tx.id, 'approved')} className="flex items-center space-x-1 bg-green-50 text-green-600 px-3 py-1 rounded-md hover:bg-green-100">
                      <CheckCircle className="w-4 h-4" />
                      <span>通过</span>
                    </button>
                    <button onClick={() => handleRechargeStatus(tx.id, 'rejected')} className="flex items-center space-x-1 bg-red-50 text-red-600 px-3 py-1 rounded-md hover:bg-red-100">
                      <XCircle className="w-4 h-4" />
                      <span>拒绝</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-gray-900 flex items-center space-x-2">
            <UsersIcon className="w-6 h-6 text-indigo-600" />
            <span>{user?.role === 'admin' ? '所有用户' : '我的供应商'}</span>
          </h2>
          {(user?.role === 'admin' || user?.role === 'factory') && (
            <button onClick={() => {
              setNewUser({ username: '', password: '', role: user?.role === 'factory' ? 'supplier' : 'seller' });
              setIsCreateModalOpen(true);
            }} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors flex items-center space-x-2">
              <UserPlus className="w-5 h-5" />
              <span>添加用户</span>
            </button>
          )}
        </div>
        <div className="bg-white shadow-sm rounded-xl border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">用户名</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">角色</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">邀请码</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">邀请人ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">余额</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">积分</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">注册时间</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{u.id}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{u.username}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 capitalize">{u.role === 'admin' ? '管理员' : u.role === 'factory' ? '工厂' : u.role === 'supplier' ? '供应商' : '买家'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-indigo-600">{u.invite_code}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{u.inviter_id || '-'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${u.balance.toFixed(2)}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{u.points}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{format(new Date(u.created_at), 'yyyy-MM-dd')}</td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">暂无用户</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900">创建新用户</h2>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-gray-400 hover:text-gray-600">&times;</button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
                <input type="text" required value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
                <input type="password" required value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">角色</label>
                <select value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none">
                  {user?.role === 'admin' && (
                    <>
                      <option value="seller">买家 (Seller)</option>
                      <option value="factory">工厂 (Factory)</option>
                      <option value="supplier">供应商 (Supplier)</option>
                      <option value="admin">管理员 (Admin)</option>
                    </>
                  )}
                  {user?.role === 'factory' && (
                    <option value="supplier">供应商 (Supplier)</option>
                  )}
                </select>
              </div>
              <div className="pt-4">
                <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors">创建用户</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
