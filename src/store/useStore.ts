import { create } from 'zustand';

interface User {
  id: number;
  username: string;
  role: 'admin' | 'supplier' | 'factory' | 'seller';
  factory_id?: number;
  balance: number;
  points: number;
  invite_code?: string;
  level: 'normal' | 'member' | 'agent';
}

interface StoreState {
  user: User | null;
  token: string | null;
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  logout: () => void;
}

export const useStore = create<StoreState>((set) => ({
  user: null,
  token: localStorage.getItem('token'),
  setUser: (user) => set({ user }),
  setToken: (token) => {
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
    set({ token });
  },
  logout: () => {
    localStorage.removeItem('token');
    set({ user: null, token: null });
  },
}));
