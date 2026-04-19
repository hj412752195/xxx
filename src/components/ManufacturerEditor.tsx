import React, { useState } from 'react';
import { Manufacturer, Product, QRCode, PriceBracket, Addon } from '../types';
import { Plus, Trash2, Save, X, Eye, EyeOff } from 'lucide-react';

interface Props {
  manufacturer: Manufacturer;
  onSave: (m: Manufacturer) => void;
  onCancel: () => void;
}

export default function ManufacturerEditor({ manufacturer, onSave, onCancel }: Props) {
  const [m, setM] = useState<Manufacturer>({ ...manufacturer });
  const [showApiKey, setShowApiKey] = useState(false);

  const handleSave = () => {
    onSave(m);
  };

  const addQRCode = () => {
    const newQRCodes = [...(m.qrcodes || []), { url: '', label: '' }];
    setM({ ...m, qrcodes: newQRCodes });
  };

  const updateQRCode = (index: number, field: keyof QRCode, value: string) => {
    const newQRCodes = [...(m.qrcodes || [])];
    newQRCodes[index] = { ...newQRCodes[index], [field]: value };
    setM({ ...m, qrcodes: newQRCodes });
  };

  const removeQRCode = (index: number) => {
    const newQRCodes = [...(m.qrcodes || [])];
    newQRCodes.splice(index, 1);
    setM({ ...m, qrcodes: newQRCodes });
  };

  const addProduct = () => {
    const newProducts = [...(m.products || []), {
      id: 'p' + Date.now(),
      name: '新产品',
      image: '',
      defaultConfig: [],
      brackets: [],
      addons: []
    }];
    setM({ ...m, products: newProducts });
  };

  const updateProduct = (index: number, field: keyof Product, value: any) => {
    const newProducts = [...(m.products || [])];
    newProducts[index] = { ...newProducts[index], [field]: value };
    setM({ ...m, products: newProducts });
  };

  const removeProduct = (index: number) => {
    const newProducts = [...(m.products || [])];
    newProducts.splice(index, 1);
    setM({ ...m, products: newProducts });
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 mb-8">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold">编辑厂家账号: {m.name}</h2>
        <div className="flex gap-2">
          <button onClick={onCancel} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-gray-300">
            <X className="w-4 h-4" /> 取消
          </button>
          <button onClick={handleSave} className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700">
            <Save className="w-4 h-4" /> 保存修改
          </button>
        </div>
      </div>

      <div className="space-y-8">
        {/* 基础信息 */}
        <section>
          <h3 className="text-lg font-semibold mb-3 border-b pb-2">基础信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">厂家名称</label>
              <input className="border p-2 rounded w-full" value={m.name} onChange={e => setM({...m, name: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">子域名 (如: jb)</label>
              <input className="border p-2 rounded w-full" value={m.subdomain || ''} onChange={e => setM({...m, subdomain: e.target.value.toLowerCase()})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">登录用户名</label>
              <input className="border p-2 rounded w-full" value={m.username} onChange={e => setM({...m, username: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">登录密码</label>
              <input type="password" className="border p-2 rounded w-full" value={m.password || ''} onChange={e => setM({...m, password: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">API 地址</label>
              <input className="border p-2 rounded w-full" value={m.apiUrl || ''} onChange={e => setM({...m, apiUrl: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">API Key</label>
              <div className="relative">
                <input 
                  type={showApiKey ? "text" : "password"} 
                  className="border p-2 rounded w-full pr-10" 
                  value={m.apiKey || ''} 
                  onChange={e => setM({...m, apiKey: e.target.value})} 
                />
                <button 
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">厂家LOGO (URL)</label>
              <input className="border p-2 rounded w-full" value={m.logo || ''} onChange={e => setM({...m, logo: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">地址</label>
              <input className="border p-2 rounded w-full" value={m.address || ''} onChange={e => setM({...m, address: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">电话</label>
              <input className="border p-2 rounded w-full" value={m.phone || ''} onChange={e => setM({...m, phone: e.target.value})} />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">QQ</label>
              <input className="border p-2 rounded w-full" value={m.qq || ''} onChange={e => setM({...m, qq: e.target.value})} />
            </div>
          </div>
        </section>

        {/* 微信二维码 */}
        <section>
          <div className="flex justify-between items-center mb-3 border-b pb-2">
            <h3 className="text-lg font-semibold">微信二维码</h3>
            <button onClick={addQRCode} className="text-blue-600 text-sm flex items-center gap-1 hover:underline">
              <Plus className="w-4 h-4" /> 添加二维码
            </button>
          </div>
          <div className="space-y-3">
            {m.qrcodes?.map((qr, index) => (
              <div key={index} className="flex gap-4 items-center bg-gray-50 p-3 rounded">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">微信名称/标签</label>
                  <input className="border p-2 rounded w-full" value={qr.label} onChange={e => updateQRCode(index, 'label', e.target.value)} />
                </div>
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">二维码图片URL</label>
                  <input className="border p-2 rounded w-full" value={qr.url} onChange={e => updateQRCode(index, 'url', e.target.value)} />
                </div>
                <button onClick={() => removeQRCode(index)} className="text-red-500 mt-5 hover:text-red-700">
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            ))}
            {(!m.qrcodes || m.qrcodes.length === 0) && <p className="text-sm text-gray-500">暂无二维码</p>}
          </div>
        </section>

        {/* 产品配置 */}
        <section>
          <div className="flex justify-between items-center mb-3 border-b pb-2">
            <h3 className="text-lg font-semibold">产品及配置</h3>
            <button onClick={addProduct} className="text-blue-600 text-sm flex items-center gap-1 hover:underline">
              <Plus className="w-4 h-4" /> 添加产品
            </button>
          </div>
          <div className="space-y-6">
            {m.products?.map((product, pIndex) => (
              <div key={product.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                <div className="flex justify-between items-start mb-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 mr-4">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">产品名称</label>
                      <input className="border p-2 rounded w-full" value={product.name} onChange={e => updateProduct(pIndex, 'name', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">产品图片URL</label>
                      <input className="border p-2 rounded w-full" value={product.image} onChange={e => updateProduct(pIndex, 'image', e.target.value)} />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-gray-500 mb-1">默认配置 (每行一项)</label>
                      <textarea 
                        className="border p-2 rounded w-full h-24" 
                        value={product.defaultConfig.join('\n')} 
                        onChange={e => updateProduct(pIndex, 'defaultConfig', e.target.value.split('\n').filter(s => s.trim()))} 
                      />
                    </div>
                  </div>
                  <button onClick={() => removeProduct(pIndex)} className="text-red-500 hover:text-red-700">
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* 阶梯价格 */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="text-sm font-semibold">阶梯价格</h4>
                      <button 
                        onClick={() => {
                          const newBrackets = [...product.brackets, { range: [0, 0], priceEn: 0, priceCn: 0, unit: 'cm' as const }];
                          updateProduct(pIndex, 'brackets', newBrackets);
                        }}
                        className="text-blue-600 text-xs flex items-center gap-1 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> 添加阶梯
                      </button>
                    </div>
                    <div className="space-y-2">
                      {product.brackets.map((bracket, bIndex) => (
                        <div key={bIndex} className="flex gap-2 items-center bg-white p-2 rounded border">
                          <input 
                            className="border p-1 rounded w-16 text-sm" 
                            placeholder="Min"
                            value={bracket.range === 'above' ? '' : bracket.range[0]} 
                            onChange={e => {
                              const newBrackets = [...product.brackets];
                              if (newBrackets[bIndex].range !== 'above') {
                                (newBrackets[bIndex].range as [number, number])[0] = Number(e.target.value);
                                updateProduct(pIndex, 'brackets', newBrackets);
                              }
                            }}
                          />
                          <span className="text-gray-500">-</span>
                          <input 
                            className="border p-1 rounded w-16 text-sm" 
                            placeholder="Max"
                            value={bracket.range === 'above' ? '以上' : bracket.range[1]} 
                            onChange={e => {
                              const newBrackets = [...product.brackets];
                              if (e.target.value === '以上') {
                                newBrackets[bIndex].range = 'above';
                              } else if (newBrackets[bIndex].range !== 'above') {
                                (newBrackets[bIndex].range as [number, number])[1] = Number(e.target.value);
                              }
                              updateProduct(pIndex, 'brackets', newBrackets);
                            }}
                          />
                          <input 
                            className="border p-1 rounded w-16 text-sm" 
                            placeholder="英文价"
                            value={bracket.priceEn} 
                            onChange={e => {
                              const newBrackets = [...product.brackets];
                              newBrackets[bIndex].priceEn = Number(e.target.value);
                              updateProduct(pIndex, 'brackets', newBrackets);
                            }}
                          />
                          <input 
                            className="border p-1 rounded w-16 text-sm" 
                            placeholder="中文价"
                            value={bracket.priceCn} 
                            onChange={e => {
                              const newBrackets = [...product.brackets];
                              newBrackets[bIndex].priceCn = Number(e.target.value);
                              updateProduct(pIndex, 'brackets', newBrackets);
                            }}
                          />
                          <select 
                            className="border p-1 rounded text-sm"
                            value={bracket.unit}
                            onChange={e => {
                              const newBrackets = [...product.brackets];
                              newBrackets[bIndex].unit = e.target.value as 'cm' | 'm2';
                              updateProduct(pIndex, 'brackets', newBrackets);
                            }}
                          >
                            <option value="cm">cm</option>
                            <option value="m2">m2</option>
                          </select>
                          <button 
                            onClick={() => {
                              const newBrackets = [...product.brackets];
                              newBrackets.splice(bIndex, 1);
                              updateProduct(pIndex, 'brackets', newBrackets);
                            }}
                            className="text-red-500 hover:text-red-700 ml-auto"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 增项配置 */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="text-sm font-semibold">增项配置</h4>
                      <button 
                        onClick={() => {
                          const newAddons = [...product.addons, { name: '', price: 0, unit: 'cm' as const }];
                          updateProduct(pIndex, 'addons', newAddons);
                        }}
                        className="text-blue-600 text-xs flex items-center gap-1 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> 添加增项
                      </button>
                    </div>
                    <div className="space-y-2">
                      {product.addons.map((addon, aIndex) => (
                        <div key={aIndex} className="flex gap-2 items-center bg-white p-2 rounded border">
                          <input 
                            className="border p-1 rounded flex-1 text-sm" 
                            placeholder="增项名称"
                            value={addon.name} 
                            onChange={e => {
                              const newAddons = [...product.addons];
                              newAddons[aIndex].name = e.target.value;
                              updateProduct(pIndex, 'addons', newAddons);
                            }}
                          />
                          <input 
                            className="border p-1 rounded w-20 text-sm" 
                            placeholder="价格"
                            value={addon.price} 
                            onChange={e => {
                              const newAddons = [...product.addons];
                              newAddons[aIndex].price = Number(e.target.value);
                              updateProduct(pIndex, 'addons', newAddons);
                            }}
                          />
                          <select 
                            className="border p-1 rounded text-sm w-20"
                            value={addon.unit}
                            onChange={e => {
                              const newAddons = [...product.addons];
                              newAddons[aIndex].unit = e.target.value as 'cm' | 'piece' | 'm2';
                              updateProduct(pIndex, 'addons', newAddons);
                            }}
                          >
                            <option value="cm">/cm</option>
                            <option value="piece">/个</option>
                            <option value="m2">/m2</option>
                          </select>
                          <button 
                            onClick={() => {
                              const newAddons = [...product.addons];
                              newAddons.splice(aIndex, 1);
                              updateProduct(pIndex, 'addons', newAddons);
                            }}
                            className="text-red-500 hover:text-red-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {(!m.products || m.products.length === 0) && <p className="text-sm text-gray-500">暂无产品</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
