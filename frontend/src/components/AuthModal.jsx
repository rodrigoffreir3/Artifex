import React, { useState } from 'react';

export default function AuthModal({ onAuthSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const url = isRegister 
      ? `http://${window.location.hostname}:5000/auth/register`
      : `http://${window.location.hostname}:5000/auth/login`;

    const body = isRegister 
      ? { username, email, password }
      : { username, password };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Erro na autenticação');
      }

      sessionStorage.setItem('maker_token', data.token);
      sessionStorage.setItem('maker_username', data.username);
      onAuthSuccess(data.token, data.username);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-8 shadow-2xl flex flex-col gap-6">
        <div className="text-center">
          <h2 className="text-2xl font-black text-white tracking-tight uppercase">
            Maker<span className="text-emerald-500">Lab</span> PaaS
          </h2>
          <p className="text-slate-400 text-xs mt-1">
            {isRegister ? 'Crie sua conta para começar' : 'Acesse sua bancada de simulação'}
          </p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-lg font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Usuário</label>
            <input 
              type="text" 
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none transition-all font-mono"
              placeholder="Digite seu usuário"
            />
          </div>

          {isRegister && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Email</label>
              <input 
                type="email" 
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none transition-all font-mono"
                placeholder="Digite seu email"
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Senha</label>
            <input 
              type="password" 
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none transition-all font-mono"
              placeholder="Digite sua senha"
            />
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm py-3 rounded-lg uppercase tracking-wider transition-all disabled:opacity-50 mt-2"
          >
            {loading ? 'Processando...' : (isRegister ? 'Registrar' : 'Entrar')}
          </button>
        </form>

        <div className="text-center">
          <button 
            onClick={() => { setIsRegister(!isRegister); setError(''); }}
            className="text-xs text-slate-400 hover:text-emerald-400 transition-all font-semibold underline underline-offset-4"
          >
            {isRegister ? 'Já possui conta? Faça o Login' : 'Não tem conta? Crie uma aqui'}
          </button>
        </div>
      </div>
    </div>
  );
}
