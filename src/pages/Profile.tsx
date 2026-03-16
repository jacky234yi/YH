import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { User, Share2, Users, TrendingUp, Copy, Check, Shield, Star, Award, ChevronRight, Info } from 'lucide-react';

export default function Profile() {
  const { user } = useStore();
  const [stats, setStats] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await api('/users/me/stats');
        setStats(data);
      } catch (e) {
        console.error(e);
      }
    };
    fetchStats();
  }, []);

  const copyInviteCode = () => {
    if (user?.invite_code) {
      navigator.clipboard.writeText(user.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getLevelName = (level: string) => {
    switch (level) {
      case 'agent': return '代理用户';
      case 'member': return '会员用户';
      default: return '普通用户';
    }
  };

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'agent': return <Award className="w-6 h-6 text-blue-600" />;
      case 'member': return <Star className="w-6 h-6 text-yellow-600" />;
      default: return <Shield className="w-6 h-6 text-gray-600" />;
    }
  };

  if (!stats) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="bg-indigo-600 h-32 relative">
          <div className="absolute -bottom-12 left-8">
            <div className="bg-white p-2 rounded-2xl shadow-lg">
              <div className="bg-indigo-100 w-24 h-24 rounded-xl flex items-center justify-center">
                <User className="w-12 h-12 text-indigo-600" />
              </div>
            </div>
          </div>
        </div>
        <div className="pt-16 pb-8 px-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <div className="flex items-center space-x-3">
                <h1 className="text-2xl font-bold text-gray-900">{user?.username}</h1>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold flex items-center space-x-1 ${
                  user?.level === 'agent' ? 'bg-blue-100 text-blue-700' : 
                  user?.level === 'member' ? 'bg-yellow-100 text-yellow-700' : 
                  'bg-gray-100 text-gray-700'
                }`}>
                  {getLevelIcon(user?.level || 'normal')}
                  <span>{getLevelName(user?.level || 'normal')}</span>
                </span>
              </div>
              <p className="text-gray-500 mt-1">账户角色: {user?.role === 'admin' ? '管理员' : user?.role === 'factory' ? '工厂' : user?.role === 'supplier' ? '供应商' : '买家'}</p>
            </div>
            <div className="bg-indigo-50 px-4 py-2 rounded-xl border border-indigo-100 w-full md:w-auto">
              <p className="text-xs text-indigo-600 font-bold uppercase tracking-wider mb-1">我的邀请码</p>
              <div className="flex items-center justify-between space-x-3">
                <span className="text-xl font-mono font-bold text-indigo-700">{user?.invite_code}</span>
                <button 
                  onClick={copyInviteCode}
                  className="p-1.5 hover:bg-indigo-100 rounded-lg transition-colors text-indigo-600"
                  title="复制邀请码"
                >
                  {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Level Progress Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
        <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
          <TrendingUp className="w-6 h-6 mr-2 text-indigo-600" />
          等级升级进度
        </h2>

        {user?.level === 'normal' && (
          <div className="space-y-6">
            <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 mb-6">
              <p className="text-indigo-800 text-sm">
                <strong>升级目标: 会员用户</strong> <br/>
                满足以下任意一项条件即可自动升级。会员用户可享受专属优惠价及客服。
              </p>
            </div>
            
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">注册天数 (目标: 60天)</span>
                  <span className="font-bold text-indigo-600">{stats.days_registered} / 60</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${Math.min(100, (stats.days_registered / 60) * 100)}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">累计消费金额 (目标: $2000)</span>
                  <span className="font-bold text-indigo-600">${stats.total_spent.toFixed(2)} / $2000</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${Math.min(100, (stats.total_spent / 2000) * 100)}%` }}></div>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-sm text-gray-500">
                <Info className="w-4 h-4" />
                <span>或者：一次性预存金额 ≥ $1000 即可立即升级。</span>
              </div>
            </div>
          </div>
        )}

        {user?.level === 'member' && (
          <div className="space-y-6">
            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 mb-6">
              <p className="text-blue-800 text-sm">
                <strong>升级目标: 代理用户</strong> <br/>
                需同时满足“推荐客户”和“拿货量/预存”条件。代理用户享受商城最低拿货底价。
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div className="flex items-center space-x-3">
                  <Users className="w-5 h-5 text-indigo-600" />
                  <span className="text-gray-700 font-medium">推荐至少 1 位新客户</span>
                </div>
                {stats.invited_count >= 1 ? (
                  <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-bold flex items-center space-x-1">
                    <Check className="w-3 h-3" />
                    <span>已达成</span>
                  </span>
                ) : (
                  <span className="bg-gray-200 text-gray-600 px-3 py-1 rounded-full text-xs font-bold">未达成</span>
                )}
              </div>

              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">累计拿货量 (本人+邀请客户, 目标: 400件)</span>
                  <span className="font-bold text-blue-600">{stats.weighted_volume.toFixed(1)} / 400</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${Math.min(100, (stats.weighted_volume / 400) * 100)}%` }}></div>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">* 牛仔裤品类, XL及以上尺码享 1.2倍 权重</p>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">累计预存金额 (目标: $10000)</span>
                  <span className="font-bold text-blue-600">${stats.total_recharge.toFixed(2)} / $10000</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${Math.min(100, (stats.total_recharge / 10000) * 100)}%` }}></div>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-sm text-gray-500">
                <Info className="w-4 h-4" />
                <span>或者：一次性预存 $10000 且已推荐 1 人即可立即升级。</span>
              </div>
            </div>
          </div>
        )}

        {user?.level === 'agent' && (
          <div className="text-center py-8 space-y-4">
            <div className="bg-blue-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto">
              <Award className="w-10 h-10 text-blue-600" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900">恭喜！您已是代理用户</h3>
            <p className="text-gray-500 max-w-md mx-auto">您已解锁商城最高等级权益，享受最低拿货底价、大码优先发货及邀请返利统计等专属服务。</p>
          </div>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center space-x-4">
          <div className="bg-blue-50 p-3 rounded-xl">
            <Users className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">已邀请客户</p>
            <p className="text-2xl font-bold text-gray-900">{stats.invited_count} <span className="text-sm font-normal text-gray-400">人</span></p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center space-x-4">
          <div className="bg-green-50 p-3 rounded-xl">
            <TrendingUp className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">加权拿货量</p>
            <p className="text-2xl font-bold text-gray-900">{stats.weighted_volume.toFixed(1)} <span className="text-sm font-normal text-gray-400">件</span></p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center space-x-4">
          <div className="bg-purple-50 p-3 rounded-xl">
            <Star className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">当前积分</p>
            <p className="text-2xl font-bold text-gray-900">{user?.points} <span className="text-sm font-normal text-gray-400">pts</span></p>
          </div>
        </div>
      </div>

      {/* Rules Section */}
      <div className="bg-indigo-50 rounded-2xl p-8 border border-indigo-100">
        <h2 className="text-lg font-bold text-indigo-900 mb-6 flex items-center">
          <Info className="w-5 h-5 mr-2" />
          等级权益与升级规则
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-4 rounded-xl border border-indigo-100">
            <h3 className="font-bold text-gray-900 mb-2 flex items-center">
              <Shield className="w-4 h-4 mr-2 text-gray-500" />
              普通用户
            </h3>
            <ul className="text-xs text-gray-600 space-y-1">
              <li>• 基础浏览、下单功能</li>
              <li>• 按原价拿货</li>
            </ul>
          </div>
          <div className="bg-white p-4 rounded-xl border border-indigo-100">
            <h3 className="font-bold text-gray-900 mb-2 flex items-center">
              <Star className="w-4 h-4 mr-2 text-yellow-500" />
              会员用户
            </h3>
            <ul className="text-xs text-gray-600 space-y-1">
              <li>• 解锁优惠拿货价</li>
              <li>• 专属客服服务</li>
              <li>• 按会员价拿货</li>
            </ul>
          </div>
          <div className="bg-white p-4 rounded-xl border border-indigo-100">
            <h3 className="font-bold text-gray-900 mb-2 flex items-center">
              <Award className="w-4 h-4 mr-2 text-blue-500" />
              代理用户
            </h3>
            <ul className="text-xs text-gray-600 space-y-1">
              <li>• 享受最低拿货底价</li>
              <li>• 邀请返利统计</li>
              <li>• 大码优先发货</li>
            </ul>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-sm font-bold text-indigo-900">详细升级条件:</h3>
          <ul className="space-y-3 text-indigo-800 text-sm">
            <li className="flex items-start">
              <span className="bg-indigo-200 text-indigo-700 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">1</span>
              <div>
                <p className="font-bold">普通 → 会员 (满足任一):</p>
                <p className="text-xs opacity-80">注册满 60 天 / 累计消费 ≥ $2000 / 一次性预存 ≥ $1000</p>
              </div>
            </li>
            <li className="flex items-start">
              <span className="bg-indigo-200 text-indigo-700 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">2</span>
              <div>
                <p className="font-bold">会员 → 代理 (需同时满足):</p>
                <p className="text-xs opacity-80">1. 已推荐至少 1 位新客户</p>
                <p className="text-xs opacity-80">2. 满足任一: 累计拿货 ≥ 400件 / 累计预存 ≥ $10000</p>
              </div>
            </li>
            <li className="flex items-start">
              <span className="bg-indigo-200 text-indigo-700 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">3</span>
              <div>
                <p className="font-bold">拿货量统计规则:</p>
                <p className="text-xs opacity-80">仅统计“牛仔裤”品类。本人及所有邀请客户的有效订单均计入。XL及以上大码享 1.2倍 权重加速升级。</p>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
