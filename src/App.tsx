/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './store/useStore';
import { api } from './services/api';
import Layout from './components/Layout';
import Login from './pages/Login';
import Products from './pages/Products';
import Orders from './pages/Orders';
import Wallet from './pages/Wallet';
import Users from './pages/Users';
import Fulfillment from './pages/Fulfillment';
import Profile from './pages/Profile';
import Statistics from './pages/Statistics';
import LogisticsBills from './pages/LogisticsBills';
import OrderQueries from './pages/OrderQueries';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { token, setUser, logout } = useStore();
  
  useEffect(() => {
    if (token) {
      api('/auth/me')
        .then(setUser)
        .catch(() => logout());
    }
  }, [token, setUser, logout]);

  if (!token) return <Navigate to="/login" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Products />} />
          <Route path="orders" element={<Orders />} />
          <Route path="fulfillment" element={<Fulfillment />} />
          <Route path="wallet" element={<Wallet />} />
          <Route path="users" element={<Users />} />
          <Route path="profile" element={<Profile />} />
          <Route path="statistics" element={<Statistics />} />
          <Route path="logistics-bills" element={<LogisticsBills />} />
          <Route path="order-queries" element={<OrderQueries />} />
        </Route>
      </Routes>
    </Router>
  );
}
