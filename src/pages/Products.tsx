import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { api } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { Plus, Edit, Trash2, ShoppingCart, AlertTriangle, X } from 'lucide-react';

export default function Products() {
  const { user } = useStore();
  const [products, setProducts] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [currentProduct, setCurrentProduct] = useState<any>(null);
  const [cart, setCart] = useState<{ product_id: number; sku_id: number; quantity: number; price: number }[]>([]);

  const fetchProducts = async () => {
    try {
      const data = await api('/products');
      setProducts(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  useWebSocket((event, data) => {
    if (event === 'data_updated' && data.type === 'product') {
      fetchProducts();
    }
  });

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除吗？')) {
      await api(`/products/${id}`, { method: 'DELETE' });
    }
  };

  const handleAddToCart = (product: any, sku: any) => {
    let price = product.price_original;
    if (user?.level === 'member') price = product.price_member;
    else if (user?.level === 'agent') price = product.price_agent;
    
    // Admin/Factory/Supplier default to best price if they buy
    if (user?.role === 'admin' || user?.role === 'factory' || user?.role === 'supplier') {
      price = product.price_agent;
    }

    setCart([...cart, { product_id: product.id, sku_id: sku.id, quantity: 1, price }]);
    alert('已加入购物车');
  };

  const handleCheckout = async (attachmentUrl: string) => {
    try {
      await api('/orders', {
        method: 'POST',
        body: JSON.stringify({ items: cart, attachment_url: attachmentUrl }),
      });
      setCart([]);
      setIsCheckoutModalOpen(false);
      alert('下单成功！');
    } catch (e: any) {
      alert(e.message);
    }
  };

  const categories = Array.from(new Set(products.map((p: any) => p.category).filter(Boolean))) as string[];
  const allCategories = ['全部', '新款', ...categories];

  const filteredProducts = products.filter(p => {
    if (selectedCategory === '全部') return true;
    if (selectedCategory === '新款') return false; // Handled separately
    return p.category === selectedCategory;
  });

  const displayProducts = selectedCategory === '新款'
    ? [...products].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 10)
    : filteredProducts;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">产品列表</h1>
        <div className="flex space-x-4">
          {cart.length > 0 && (
            <button onClick={() => setIsCheckoutModalOpen(true)} className="flex items-center space-x-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
              <ShoppingCart className="w-5 h-5" />
              <span>结账 ({cart.length})</span>
            </button>
          )}
          {(user?.role === 'admin' || user?.role === 'supplier') && (
            <button onClick={() => { setCurrentProduct(null); setIsModalOpen(true); }} className="flex items-center space-x-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">
              <Plus className="w-5 h-5" />
              <span>添加产品</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex overflow-x-auto pb-2 space-x-2 no-scrollbar">
        {allCategories.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 rounded-full whitespace-nowrap text-sm font-medium transition-colors ${
              selectedCategory === cat
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayProducts.map(p => {
          const hasLowStock = p.skus.some((sku: any) => sku.stock < 5);
          return (
          <div key={p.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow relative">
            {hasLowStock && (
              <div className="absolute top-3 left-3 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-md shadow-sm z-10 flex items-center space-x-1 animate-pulse">
                <AlertTriangle className="w-3 h-3" />
                <span>库存紧张 (Low Stock)</span>
              </div>
            )}
            <div className="relative group">
              {p.image_url && <img src={p.image_url} alt={p.name} className="w-full h-48 object-cover" />}
              {p.image_urls && p.image_urls.length > 0 && (
                <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-xs p-1 text-center opacity-0 group-hover:opacity-100 transition-opacity">
                  + {p.image_urls.length} 张图片
                </div>
              )}
            </div>
            <div className="p-5">
              <div className="flex justify-between items-start">
                <h3 className="text-lg font-semibold text-gray-900">{p.name}</h3>
                <span className="bg-indigo-100 text-indigo-800 text-xs px-2 py-1 rounded-full">{p.category}</span>
              </div>
              <p className="text-gray-500 text-sm mt-2 line-clamp-2">{p.description}</p>
              
              <div className="mt-4 space-y-2">
                <div className={`flex justify-between text-sm ${user?.level === 'normal' ? 'bg-indigo-50 p-1 rounded font-bold' : ''}`}>
                  <span className="text-gray-500">原价:</span>
                  <span className="font-medium">${p.price_original}</span>
                </div>
                <div className={`flex justify-between text-sm ${user?.level === 'member' ? 'bg-green-50 p-1 rounded font-bold' : ''}`}>
                  <span className="text-gray-500">会员价:</span>
                  <span className="font-medium text-green-600">${p.price_member}</span>
                </div>
                <div className={`flex justify-between text-sm ${(user?.level === 'agent' || user?.role === 'admin' || user?.role === 'factory' || user?.role === 'supplier') ? 'bg-blue-50 p-1 rounded font-bold' : ''}`}>
                  <span className="text-gray-500">代理价:</span>
                  <span className="font-medium text-blue-600">${p.price_agent}</span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-medium text-gray-900">尺码与库存</h4>
                  {p.size_chart_url && (
                    <a href={p.size_chart_url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 text-xs hover:underline flex items-center">
                      查看尺码表
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.skus.map((sku: any) => (
                    <div key={sku.id} className="flex items-center space-x-1 bg-gray-50 px-2 py-1 rounded border border-gray-200">
                      <span className="font-medium text-sm">{sku.size}</span>
                      <span className={`text-xs ${sku.stock < 5 ? 'text-red-500 font-bold' : 'text-gray-500'}`}>({sku.stock})</span>
                      {user?.role === 'seller' && sku.stock > 0 && (
                        <button onClick={() => handleAddToCart(p, sku)} className="ml-2 text-indigo-600 hover:text-indigo-800">
                          <ShoppingCart className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {(user?.role === 'admin' || (user?.role === 'supplier' && user.id === p.supplier_id)) && (
                <div className="mt-5 flex space-x-3">
                  <button onClick={() => { setCurrentProduct(p); setIsModalOpen(true); }} className="flex-1 flex justify-center items-center space-x-1 bg-gray-100 text-gray-700 py-2 rounded-lg hover:bg-gray-200 transition-colors">
                    <Edit className="w-4 h-4" />
                    <span>编辑</span>
                  </button>
                  <button onClick={() => handleDelete(p.id)} className="flex-1 flex justify-center items-center space-x-1 bg-red-50 text-red-600 py-2 rounded-lg hover:bg-red-100 transition-colors">
                    <Trash2 className="w-4 h-4" />
                    <span>删除</span>
                  </button>
                </div>
              )}
            </div>
          </div>
          );
        })}
      </div>

      {isModalOpen && (
        <ProductModal product={currentProduct} categories={categories} onClose={() => setIsModalOpen(false)} onSave={fetchProducts} />
      )}

      {isCheckoutModalOpen && (
        <CheckoutModal 
          cart={cart} 
          onClose={() => setIsCheckoutModalOpen(false)} 
          onCheckout={handleCheckout} 
        />
      )}
    </div>
  );
}

function CheckoutModal({ cart, onClose, onCheckout }: { cart: any[], onClose: () => void, onCheckout: (attachmentUrl: string) => void }) {
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const uploadData = new FormData();
    uploadData.append('image', file); // The backend uses 'image' field for all uploads currently

    setIsUploading(true);
    setErrorMsg('');
    try {
      const response = await api('/upload', {
        method: 'POST',
        body: uploadData,
      });
      setAttachmentUrl(response.url);
    } catch (error: any) {
      setErrorMsg('文件上传失败: ' + error.message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-900">确认下单</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">&times;</button>
        </div>
        <div className="p-6 space-y-4">
          {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{errorMsg}</div>}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">平台订单附件 (可选)</label>
            <p className="text-xs text-gray-500 mb-2">您可以上传包含 PO号、SKU号等信息的文档或截图</p>
            <div className="flex space-x-2">
              <input type="text" value={attachmentUrl} onChange={e => setAttachmentUrl(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="输入文件链接或上传" />
              <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg border border-gray-300 transition-colors flex items-center justify-center whitespace-nowrap">
                {isUploading ? '上传中...' : '选择文件'}
                <input type="file" className="hidden" onChange={handleFileUpload} disabled={isUploading} />
              </label>
            </div>
            {attachmentUrl && (
              <div className="mt-2 text-sm text-green-600 flex items-center">
                <span className="truncate">已添加附件: {attachmentUrl.split('/').pop()}</span>
              </div>
            )}
          </div>
          <div className="flex justify-end space-x-3 pt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">取消</button>
            <button type="button" onClick={() => onCheckout(attachmentUrl)} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">确认下单</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductModal({ product, categories, onClose, onSave }: { product: any, categories: string[], onClose: () => void, onSave: () => void }) {
  const [formData, setFormData] = useState(() => {
    if (product) {
      return {
        ...product,
        description: product.description || '',
        category: product.category || '',
        image_url: product.image_url || '',
        image_urls: product.image_urls || [],
        size_chart_url: product.size_chart_url || '',
      };
    }
    return {
      name: '', description: '', category: '', price_original: 0, price_member: 0, price_agent: 0, image_url: '', image_urls: [], size_chart_url: '',
      skus: [{ size: 'S', stock: 0 }, { size: 'M', stock: 0 }, { size: 'L', stock: 0 }, { size: 'XL', stock: 0 }]
    };
  });

  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'main' | 'additional' | 'size_chart') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const uploadData = new FormData();
    uploadData.append('image', file);

    setIsUploading(true);
    setErrorMsg('');
    try {
      const response = await api('/upload', {
        method: 'POST',
        body: uploadData,
      });
      if (type === 'main') {
        setFormData(prev => ({ ...prev, image_url: response.url }));
      } else if (type === 'additional') {
        setFormData(prev => ({ ...prev, image_urls: [...(prev.image_urls || []), response.url].slice(0, 6) }));
      } else if (type === 'size_chart') {
        setFormData(prev => ({ ...prev, size_chart_url: response.url }));
      }
    } catch (error: any) {
      setErrorMsg('图片上传失败: ' + error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      if (product) {
        await api(`/products/${product.id}`, { method: 'PUT', body: JSON.stringify(formData) });
      } else {
        await api('/products', { method: 'POST', body: JSON.stringify(formData) });
      }
      onSave();
      onClose();
    } catch (e: any) {
      setErrorMsg(e.message || '保存失败，请重试');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white z-10">
          <h2 className="text-xl font-bold text-gray-900">{product ? '编辑产品' : '添加产品'}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {errorMsg && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-6">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">产品名称</label>
              <input type="text" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">产品描述</label>
              <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" rows={3}></textarea>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">分类</label>
              <input 
                type="text" 
                list="category-options"
                value={formData.category} 
                onChange={e => setFormData({...formData, category: e.target.value})} 
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" 
                placeholder="选择或输入新分类"
              />
              <datalist id="category-options">
                {categories.map(c => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">主图链接或上传</label>
              <div className="flex space-x-2">
                <input type="text" value={formData.image_url} onChange={e => setFormData({...formData, image_url: e.target.value})} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="输入图片链接或上传" />
                <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg border border-gray-300 transition-colors flex items-center justify-center whitespace-nowrap">
                  {isUploading ? '上传中...' : '选择图片'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'main')} disabled={isUploading} />
                </label>
              </div>
              {formData.image_url && (
                <div className="mt-2">
                  <img src={formData.image_url} alt="主图预览" className="h-20 w-20 object-cover rounded-lg border border-gray-200" />
                </div>
              )}
            </div>
            
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">附加图片 (最多6张)</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {(formData.image_urls || []).map((url: string, index: number) => (
                  <div key={index} className="relative">
                    <img src={url} alt={`附加图片 ${index + 1}`} className="h-20 w-20 object-cover rounded-lg border border-gray-200" />
                    <button 
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, image_urls: prev.image_urls.filter((_: any, i: number) => i !== index) }))}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {(formData.image_urls || []).length < 6 && (
                  <label className="cursor-pointer h-20 w-20 bg-gray-50 hover:bg-gray-100 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center text-gray-500 transition-colors">
                    <span className="text-2xl leading-none">+</span>
                    <span className="text-xs mt-1">上传</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'additional')} disabled={isUploading} />
                  </label>
                )}
              </div>
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">尺码表图片</label>
              <div className="flex space-x-2">
                <input type="text" value={formData.size_chart_url || ''} onChange={e => setFormData({...formData, size_chart_url: e.target.value})} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="输入图片链接或上传" />
                <label className="cursor-pointer bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg border border-gray-300 transition-colors flex items-center justify-center whitespace-nowrap">
                  {isUploading ? '上传中...' : '选择图片'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'size_chart')} disabled={isUploading} />
                </label>
              </div>
              {formData.size_chart_url && (
                <div className="mt-2">
                  <img src={formData.size_chart_url} alt="尺码表预览" className="h-20 w-auto object-contain rounded-lg border border-gray-200" />
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">原价</label>
              <input type="number" step="0.01" required value={formData.price_original === '' ? '' : formData.price_original} onChange={e => setFormData({...formData, price_original: e.target.value === '' ? '' : parseFloat(e.target.value)})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">会员价</label>
              <input type="number" step="0.01" required value={formData.price_member === '' ? '' : formData.price_member} onChange={e => setFormData({...formData, price_member: e.target.value === '' ? '' : parseFloat(e.target.value)})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">代理价</label>
              <input type="number" step="0.01" required value={formData.price_agent === '' ? '' : formData.price_agent} onChange={e => setFormData({...formData, price_agent: e.target.value === '' ? '' : parseFloat(e.target.value)})} className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-medium text-gray-900">SKU (尺码与库存)</h3>
              <button type="button" onClick={() => setFormData({...formData, skus: [...formData.skus, { size: '', stock: 0 }]})} className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center">
                <Plus className="w-4 h-4 mr-1" /> 添加尺码
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {formData.skus.map((sku: any, idx: number) => (
                <div key={idx} className="bg-gray-50 p-3 rounded-lg border border-gray-200 relative group">
                  <button type="button" onClick={() => {
                    const newSkus = formData.skus.filter((_: any, i: number) => i !== idx);
                    setFormData({...formData, skus: newSkus});
                  }} className="absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity" title="删除尺码">
                    <X className="w-3 h-3" />
                  </button>
                  <div className="mb-2">
                    <label className="block text-xs font-medium text-gray-500 mb-1">尺码名称</label>
                    <input type="text" required value={sku.size} onChange={e => {
                      const newSkus = [...formData.skus];
                      newSkus[idx].size = e.target.value;
                      setFormData({...formData, skus: newSkus});
                    }} className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="如: S, 38" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">库存数量</label>
                    <input type="number" required value={sku.stock === '' ? '' : sku.stock} onChange={e => {
                      const newSkus = [...formData.skus];
                      newSkus[idx].stock = e.target.value === '' ? '' : parseInt(e.target.value);
                      setFormData({...formData, skus: newSkus});
                    }} className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-6 border-t border-gray-100">
            <button type="button" onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">取消</button>
            <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors">保存产品</button>
          </div>
        </form>
      </div>
    </div>
  );
}
