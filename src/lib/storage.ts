import { Manufacturer } from '../types';
import { manufacturers as defaultManufacturers } from '../data/manufacturersData';

const STORAGE_KEY = 'ad_ai_system_data';

interface AppData {
  manufacturers: Manufacturer[];
}

export const storageService = {
  getData(): AppData {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      return { manufacturers: defaultManufacturers };
    }
    try {
      const parsedData = JSON.parse(data) as AppData;
      
      // Force update default manufacturer (m1) from code to ensure latest products/images
      const defaultM1 = defaultManufacturers.find(m => m.id === 'm1');
      let migrated = false;
      
      if (defaultM1) {
        // Migration: update old image paths for ALL manufacturers based on defaultM1
        parsedData.manufacturers.forEach(m => {
          if (m.products) {
            m.products.forEach(p => {
              const defaultProduct = defaultM1.products.find(dp => dp.id === p.id);
              if (defaultProduct && p.image !== defaultProduct.image) {
                p.image = defaultProduct.image;
                migrated = true;
              }
            });
          }
        });
        if (migrated) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedData));
        }
      }
      return parsedData;
    } catch (e) {
      return { manufacturers: defaultManufacturers };
    }
  },

  saveData(data: AppData) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  },

  getManufacturers(): Manufacturer[] {
    return this.getData().manufacturers;
  },

  saveManufacturer(manufacturer: Manufacturer) {
    const data = this.getData();
    const index = data.manufacturers.findIndex(m => m.id === manufacturer.id);
    if (index > -1) {
      data.manufacturers[index] = manufacturer;
    } else {
      data.manufacturers.push(manufacturer);
    }
    this.saveData(data);
  },

  deleteManufacturer(id: string) {
    const data = this.getData();
    data.manufacturers = data.manufacturers.filter(m => m.id !== id);
    this.saveData(data);
  },

  login(username: string, password: string): Manufacturer | 'admin' | null {
    if (username === 'superadmin' && password === 'admin888') {
      return 'admin';
    }
    const manufacturers = this.getManufacturers();
    const found = manufacturers.find(m => m.username === username && m.password === password);
    if (found && found.status === 'active') {
      return found;
    }
    return null;
  }
};
