import React, { createContext, useContext, useState, useEffect } from 'react';
import { Manufacturer } from './types';
import { storageService } from './lib/storage';

interface AuthContextType {
  user: Manufacturer | 'admin' | null;
  isLoggedIn: boolean;
  login: (username: string, password: string) => boolean;
  logout: () => void;
  currentManufacturer: Manufacturer | null;
  updateManufacturer: (m: Manufacturer) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Manufacturer | 'admin' | null>(() => {
    const saved = localStorage.getItem('ad_ai_session');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed === 'admin') return 'admin';
      const manufacturers = storageService.getManufacturers();
      const m = manufacturers.find(m => m.id === parsed.id);
      if (m && m.status === 'active') return m;
    }
    
    // Subdomain detection
    const hostname = window.location.hostname;
    const parts = hostname.split('.');
    
    // Support: jx.guanggaozi.top (parts: ['jx', 'guanggaozi', 'top'])
    // Support: jx.localhost (parts: ['jx', 'localhost'])
    let subdomain = '';
    
    // If it's guanggaozi.top (parts: ['guanggaozi', 'top']), length is 2. No subdomain.
    // If it's admin.guanggaozi.top (parts: ['admin', 'guanggaozi', 'top']), length is 3. subdomain is 'admin'.
    if (parts.length >= 3) {
      subdomain = parts[0];
    } else if (parts.length === 2 && parts[1] === 'localhost') {
      subdomain = parts[0];
    }

    // Special case: 'www' or 'admin' should not automatically load a manufacturer
    if (subdomain && subdomain !== 'www' && subdomain !== 'admin') {
      const manufacturers = storageService.getManufacturers();
      const m = manufacturers.find(m => m.subdomain === subdomain);
      if (m && m.status === 'active') return m;
    }

    // Fallback for testing: check for ?s=subdomain
    const params = new URLSearchParams(window.location.search);
    const sParam = params.get('s');
    if (sParam) subdomain = sParam;

    if (subdomain) {
      const manufacturers = storageService.getManufacturers();
      const m = manufacturers.find(m => m.subdomain === subdomain);
      if (m && m.status === 'active') return m;
    }

    // Check for public manufacturer ID in URL (fallback)
    const mId = params.get('m');
    if (mId) {
      const manufacturers = storageService.getManufacturers();
      const m = manufacturers.find(m => m.id === mId);
      if (m && m.status === 'active') return m;
    }
    
    return null;
  });

  const login = (username: string, password: string) => {
    const result = storageService.login(username, password);
    if (result) {
      setUser(result);
      localStorage.setItem('ad_ai_session', JSON.stringify(result === 'admin' ? 'admin' : { id: result.id }));
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('ad_ai_session');
  };

  const updateManufacturer = (m: Manufacturer) => {
    storageService.saveManufacturer(m);
    if (user && typeof user !== 'string' && user.id === m.id) {
      setUser(m);
    }
  };

  const currentManufacturer = user && typeof user !== 'string' ? user : null;

  const isLoggedIn = !!localStorage.getItem('ad_ai_session');

  return (
    <AuthContext.Provider value={{ user, isLoggedIn, login, logout, currentManufacturer, updateManufacturer }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
