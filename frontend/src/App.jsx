import React, { useState, useEffect } from 'react';
import { ReactFlowProvider } from 'reactflow';
import AuthModal from './components/AuthModal';
import MakerStudio from './components/MakerStudio';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('maker_token') || null);
  const [username, setUsername] = useState(localStorage.getItem('maker_username') || '');

  useEffect(() => {
    const handleAuthLogout = () => {
      setToken(null);
      setUsername('');
    };

    window.addEventListener('maker_auth_logout', handleAuthLogout);
    return () => window.removeEventListener('maker_auth_logout', handleAuthLogout);
  }, []);

  const handleAuthSuccess = (t, u) => {
    localStorage.setItem('maker_token', t);
    localStorage.setItem('maker_username', u);
    setToken(t);
    setUsername(u);
  };

  const handleLogout = () => {
    localStorage.removeItem('maker_token');
    localStorage.removeItem('maker_username');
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