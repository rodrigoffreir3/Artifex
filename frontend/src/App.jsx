import React, { useState } from 'react';
import axios from 'axios';
import { ReactFlowProvider } from 'reactflow';
import AuthModal from './components/AuthModal';
import MakerStudio from './components/MakerStudio';

// Configura o interceptor global do Axios para incluir o JWT em todas as requisições (SPEC-006)
axios.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('maker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

export default function App() {
  const [token, setToken] = useState(sessionStorage.getItem('maker_token') || null);
  const [username, setUsername] = useState(sessionStorage.getItem('maker_username') || '');

  const handleAuthSuccess = (t, u) => {
    sessionStorage.setItem('maker_token', t);
    sessionStorage.setItem('maker_username', u);
    setToken(t);
    setUsername(u);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('maker_token');
    sessionStorage.removeItem('maker_username');
    setToken(null);
    setUsername('');
  };

  if (!token) {
    return <AuthModal onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <ReactFlowProvider>
      <MakerStudio token={token} username={username} onLogout={handleLogout} />
    </ReactFlowProvider>
  );
}