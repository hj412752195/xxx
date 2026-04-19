export interface Addon {
  name: string;
  price: number;
  unit: 'cm' | 'piece' | 'm2';
}

export interface PriceBracket {
  range: [number, number] | 'above';
  priceEn: number;
  priceCn: number;
  unit: 'cm' | 'm2';
}

export interface Product {
  id: string;
  name: string;
  image: string;
  defaultConfig: string[];
  brackets: PriceBracket[];
  addons: Addon[];
  category?: string;
}

export interface QRCode {
  url: string;
  label: string;
}

export interface Manufacturer {
  id: string;
  username: string;
  password?: string;
  subdomain?: string;
  name: string;
  logo?: string;
  address?: string;
  phone?: string;
  qq?: string;
  qrcodes?: QRCode[];
  products?: Product[];
  status: 'active' | 'disabled';
  apiUrl?: string;
  apiKey?: string;
}

export interface QuoteInput {
  product: Product;
  quantity: number;
  language: 'en' | 'cn';
  selectedAddons: string[]; 
}

export interface CalculatedItem {
  name: string;
  type: 'logo' | 'chinese' | 'english';
  width: number;
  height: number;
  pricingLength: number;
  pricingArea: number;
  formula: string;
  unitPrice: number;
  itemBasePrice: number;
  itemAddonPrice: number;
  selectedAddons: string[];
  itemProduct: Product;
  isOutOfRange?: boolean;
  thumbnailUrl?: string;
}

export interface QuoteResult {
  items: CalculatedItem[];
  totalLength: number;
  totalArea: number;
  basePrice: number;
  addonPrice: number;
  totalPrice: number;
  calculationProcess: string[];
  powerSupplyCount?: number;
}
