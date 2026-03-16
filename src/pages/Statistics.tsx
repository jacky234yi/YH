import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Download, TrendingUp, Calendar, Users, PackageSearch, FileText, ExternalLink } from 'lucide-react';

export default function Statistics() {
  const { user } = useStore();
  const [view, setView] = useState<'trend' | 'product' | 'reconciliation'>('trend');
  const [stats, setStats] = useState<any[]>([]);
  const [productStats, setProductStats] = useState<any[]>([]);
  const [reconciliationStats, setReconciliationStats] = useState<any[]>([]);
  const [type, setType] = useState<'daily' | 'monthly'>('daily');
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [buyers, setBuyers] = useState<any[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<string>('');
  const [selectedBuyer, setSelectedBuyer] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (user?.role === 'factory') {
      fetchSuppliers();
      fetchBuyers();
    }
  }, [user]);

  useEffect(() => {
    if (view === 'trend') {
      fetchTrendStats();
    } else if (view === 'product') {
      fetchProductStats();
    } else {
      fetchReconciliationStats();
    }
  }, [view, type, selectedSupplier, selectedBuyer]);

  const fetchSuppliers = async () => {
    try {
      const data = await api('/users');
      setSuppliers(data.filter((u: any) => u.role === 'supplier'));
    } catch (e) {
      console.error(e);
    }
  };

  const fetchBuyers = async () => {
    try {
      const data = await api('/factory/buyers');
      setBuyers(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchTrendStats = async () => {
    setIsLoading(true);
    try {
      let url = `/statistics?type=${type}`;
      if (selectedSupplier) url += `&supplier_id=${selectedSupplier}`;
      if (selectedBuyer) url += `&buyer_id=${selectedBuyer}`;
      const data = await api(url);
      setStats(data.reverse()); // Reverse to show chronological order in charts
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProductStats = async () => {
    setIsLoading(true);
    try {
      let url = `/statistics/products?`;
      if (selectedSupplier) url += `&supplier_id=${selectedSupplier}`;
      if (selectedBuyer) url += `&buyer_id=${selectedBuyer}`;
      const data = await api(url);
      setProductStats(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchReconciliationStats = async () => {
    setIsLoading(true);
    try {
      let url = `/statistics/reconciliation?`;
      if (selectedSupplier) url += `&supplier_id=${selectedSupplier}`;
      if (selectedBuyer) url += `&buyer_id=${selectedBuyer}`;
      const data = await api(url);
      setReconciliationStats(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const isBuyer = user?.role === 'seller';
  const amountLabel = isBuyer ? '消费金额' : '销售金额';

  const handleExport = () => {
    if (view === 'trend') {
      if (stats.length === 0) return;
      const amountLabelCsv = isBuyer ? '消费金额 ($)' : '销售金额 ($)';
      let csvContent = `日期,订单数量,${amountLabelCsv}`;
      if (!isBuyer) csvContent += ',售出商品数量';
      csvContent += '\n';

      stats.forEach(row => {
        let line = `${row.date},${row.order_count},${row.total_sales || 0}`;
        if (!isBuyer) line += `,${row.items_sold || 0}`;
        csvContent += line + '\n';
      });

      downloadCsv(csvContent, `statistics_trend_${type}_${new Date().getTime()}.csv`);
    } else if (view === 'product') {
      if (productStats.length === 0) return;
      const amountLabelCsv = isBuyer ? '消费金额 ($)' : '销售金额 ($)';
      let csvContent = `商品ID,商品名称,分类,销量,${amountLabelCsv}\n`;
      
      productStats.forEach(row => {
        csvContent += `${row.id},"${row.name}",${row.category || ''},${row.items_sold || 0},${row.total_sales || 0}\n`;
      });

      downloadCsv(csvContent, `statistics_products_${new Date().getTime()}.csv`);
    } else {
      if (reconciliationStats.length === 0) return;
      const amountLabelCsv = isBuyer ? '消费金额 ($)' : '销售金额 ($)';
      let csvContent = `订单ID,下单日期,采购商,销量,${amountLabelCsv},下单文档\n`;
      
      reconciliationStats.forEach(row => {
        const date = new Date(row.created_at).toLocaleString();
        csvContent += `${row.id},"${date}","${row.buyer_name || ''}",${row.items_sold || 0},${row.total_amount || 0},"${row.attachment_url || ''}"\n`;
      });

      downloadCsv(csvContent, `statistics_reconciliation_${new Date().getTime()}.csv`);
    }
  };

  const downloadCsv = (content: string, filename: string) => {
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-indigo-600" />
          数据统计
        </h1>
        
        <div className="flex flex-wrap items-center gap-3">
          {user?.role === 'factory' && (
            <>
              <div className="flex items-center bg-white border border-gray-300 rounded-lg px-3 py-2 shadow-sm">
                <Users className="w-4 h-4 text-gray-500 mr-2" />
                <select
                  value={selectedSupplier}
                  onChange={(e) => setSelectedSupplier(e.target.value)}
                  className="bg-transparent border-none outline-none text-sm text-gray-700"
                >
                  <option value="">所有供应商</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.username}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center bg-white border border-gray-300 rounded-lg px-3 py-2 shadow-sm">
                <Users className="w-4 h-4 text-gray-500 mr-2" />
                <select
                  value={selectedBuyer}
                  onChange={(e) => setSelectedBuyer(e.target.value)}
                  className="bg-transparent border-none outline-none text-sm text-gray-700"
                >
                  <option value="">所有采购用户</option>
                  {buyers.map(b => (
                    <option key={b.id} value={b.id}>{b.username}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setView('trend')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === 'trend' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              趋势分析
            </button>
            <button
              onClick={() => setView('product')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === 'product' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              商品分析
            </button>
            <button
              onClick={() => setView('reconciliation')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === 'reconciliation' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              对账明细
            </button>
          </div>

          {view === 'trend' && (
            <div className="flex bg-gray-100 p-1 rounded-lg">
              <button
                onClick={() => setType('daily')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  type === 'daily' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                按日
              </button>
              <button
                onClick={() => setType('monthly')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  type === 'monthly' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                按月
              </button>
            </div>
          )}

          <button
            onClick={handleExport}
            disabled={view === 'trend' ? stats.length === 0 : view === 'product' ? productStats.length === 0 : reconciliationStats.length === 0}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            <Download className="w-4 h-4" />
            导出文档
          </button>
        </div>
      </div>

      {view === 'trend' ? (
        <>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-gray-500" />
              {type === 'daily' ? '每日' : '每月'}数据趋势
            </h3>
            
            {isLoading ? (
              <div className="h-80 flex items-center justify-center text-gray-500">加载中...</div>
            ) : stats.length === 0 ? (
              <div className="h-80 flex items-center justify-center text-gray-500">暂无数据</div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} dy={10} />
                    <YAxis yAxisId="left" orientation="left" stroke="#4f46e5" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                      cursor={{ fill: '#f3f4f6' }}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    <Bar yAxisId="left" dataKey="total_sales" name={amountLabel} fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={50} />
                    <Bar yAxisId="right" dataKey="order_count" name="订单数量" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={50} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="p-4 text-sm font-semibold text-gray-900">日期</th>
                    <th className="p-4 text-sm font-semibold text-gray-900">订单数量</th>
                    <th className="p-4 text-sm font-semibold text-gray-900">{amountLabel}</th>
                    {!isBuyer && <th className="p-4 text-sm font-semibold text-gray-900">售出商品数量</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {stats.slice().reverse().map((row, i) => (
                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                      <td className="p-4 text-sm text-gray-900">{row.date}</td>
                      <td className="p-4 text-sm text-gray-600">{row.order_count}</td>
                      <td className="p-4 text-sm font-medium text-indigo-600">${(row.total_sales || 0).toFixed(2)}</td>
                      {!isBuyer && <td className="p-4 text-sm text-gray-600">{row.items_sold || 0}</td>}
                    </tr>
                  ))}
                  {stats.length === 0 && !isLoading && (
                    <tr>
                      <td colSpan={isBuyer ? 3 : 4} className="p-8 text-center text-gray-500">暂无数据</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : view === 'product' ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <PackageSearch className="w-5 h-5 text-gray-500" />
              商品数据分析
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="p-4 text-sm font-semibold text-gray-900">商品名称</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">分类</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">销量</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">{amountLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {productStats.map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50 transition-colors">
                    <td className="p-4 text-sm text-gray-900">{row.name}</td>
                    <td className="p-4 text-sm text-gray-600">{row.category || '-'}</td>
                    <td className="p-4 text-sm text-gray-600">{row.items_sold || 0}</td>
                    <td className="p-4 text-sm font-medium text-indigo-600">${(row.total_sales || 0).toFixed(2)}</td>
                  </tr>
                ))}
                {productStats.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-gray-500">暂无数据</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-500" />
              对账明细
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="p-4 text-sm font-semibold text-gray-900">订单ID</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">下单日期</th>
                  {!isBuyer && <th className="p-4 text-sm font-semibold text-gray-900">采购商</th>}
                  <th className="p-4 text-sm font-semibold text-gray-900">销量</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">{amountLabel}</th>
                  <th className="p-4 text-sm font-semibold text-gray-900">下单文档</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {reconciliationStats.map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50 transition-colors">
                    <td className="p-4 text-sm text-gray-900">#{row.id}</td>
                    <td className="p-4 text-sm text-gray-600">{new Date(row.created_at).toLocaleString()}</td>
                    {!isBuyer && <td className="p-4 text-sm text-gray-600">{row.buyer_name || '-'}</td>}
                    <td className="p-4 text-sm text-gray-600">{row.items_sold || 0}</td>
                    <td className="p-4 text-sm font-medium text-indigo-600">${(row.total_amount || 0).toFixed(2)}</td>
                    <td className="p-4 text-sm text-gray-600">
                      {row.attachment_url ? (
                        <a href={row.attachment_url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                          查看文档 <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-gray-400">无文档</span>
                      )}
                    </td>
                  </tr>
                ))}
                {reconciliationStats.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={isBuyer ? 5 : 6} className="p-8 text-center text-gray-500">暂无数据</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
