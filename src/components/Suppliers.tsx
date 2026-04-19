import React from 'react';
import { ShoppingBag, Phone, MapPin, ExternalLink } from 'lucide-react';

const suppliers = [
  {
    name: '精工字铝边带供应商',
    category: '铝材/边带',
    contact: '张经理',
    phone: '13800000001',
    address: '重庆市九龙坡区广告材料城A区',
    tags: ['高品质', '厂家直销']
  },
  {
    name: '蓝景LED模组总代',
    category: '光源/变压器',
    contact: '李女士',
    phone: '13800000002',
    address: '重庆市南岸区八公里材料市场',
    tags: ['正品保障', '现货']
  },
  {
    name: '亚克力板材批发中心',
    category: '板材',
    contact: '王先生',
    phone: '13800000003',
    address: '重庆市渝北区回兴材料库房',
    tags: ['规格齐全', '送货上门']
  }
];

export default function Suppliers() {
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 bg-orange-100 rounded-2xl text-orange-600">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">广告耗材供应商</h1>
          <p className="text-gray-500">为您精选优质的广告材料合作伙伴</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {suppliers.map((s, i) => (
          <div key={i} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <span className="px-3 py-1 bg-blue-50 text-blue-600 text-xs font-bold rounded-full uppercase tracking-wider">
                {s.category}
              </span>
              <button className="text-gray-400 hover:text-blue-600">
                <ExternalLink className="w-5 h-5" />
              </button>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">{s.name}</h3>
            <div className="space-y-3 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <span>{s.contact}: {s.phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                <span>{s.address}</span>
              </div>
            </div>
            <div className="mt-6 pt-6 border-t border-gray-50 flex flex-wrap gap-2">
              {s.tags.map(tag => (
                <span key={tag} className="text-[10px] font-bold text-gray-400 border border-gray-200 px-2 py-0.5 rounded">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-12 p-8 bg-blue-600 rounded-3xl text-white text-center">
        <h2 className="text-xl font-bold mb-2">想要入驻供应商名录？</h2>
        <p className="text-blue-100 mb-6">联系平台管理员进行审核入驻，获取更多精准客户。</p>
        <button className="bg-white text-blue-600 px-8 py-3 rounded-xl font-bold hover:bg-blue-50 transition-colors">
          立即申请
        </button>
      </div>
    </div>
  );
}
