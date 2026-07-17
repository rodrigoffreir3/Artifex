import React from 'react';
import { Trash2, Save, Activity, Play, Square } from 'lucide-react';
import { useMakerStore } from '../store/useMakerStore';

export const Toolbar = ({
  token,
  usernameState,
  myProjects,
  isSimulating,
  pyodideStatus,
  openTabs,
  activeTab,
  openTab,
  closeTab,
  handleClear,
  handleSave,
  handleSimulate,
  handleStop,
  handleLogout
}) => {
  const activeProjectId = useMakerStore(s => s.activeProjectId);
  const setActiveProjectId = useMakerStore(s => s.setActiveProjectId);

  const showArena = openTabs.some(t => t.id === 'arena2d');

  const toggleArena2D = () => {
    if (showArena) {
      closeTab('arena2d');
    } else {
      openTab('arena2d');
    }
  };

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900 flex justify-between items-center px-6 z-20 shrink-0 uppercase">
      <div className="flex items-center gap-6">
        <h1 className="text-xl font-black text-white flex items-center gap-2 tracking-tighter">
          MAKER<span className="text-emerald-500">LAB</span>
          <span className="px-2 py-0.5 text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded font-bold tracking-widest uppercase">Studio Premium</span>
        </h1>

        {/* Seletor de Projetos Multi-Tenant */}
        {token && myProjects.length > 0 && (
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 font-mono text-xs">
            <span className="text-slate-500 uppercase font-black text-[9px] tracking-widest">Projeto:</span>
            <select 
              value={activeProjectId || ''} 
              onChange={(e) => {
                const val = parseInt(e.target.value);
                setActiveProjectId(val);
              }}
              className="bg-transparent text-slate-200 border-none outline-none focus:ring-0 cursor-pointer font-bold uppercase tracking-wide"
            >
              {myProjects.map(proj => (
                <option key={proj.id} value={proj.id} className="bg-slate-900 text-slate-200">
                  {proj.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex gap-4 items-center">
        {token && (
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono font-bold tracking-widest text-slate-400 bg-slate-800/60 border border-slate-700/40 rounded px-2.5 py-1">
              👤 {usernameState}
            </span>
            <button 
              onClick={handleLogout}
              className="text-[10px] font-black uppercase text-red-400 hover:text-red-300 bg-red-950/20 border border-red-500/10 hover:border-red-500/30 px-3 py-1.5 rounded transition-all active:scale-95 shrink-0"
            >
              Sair
            </button>
          </div>
        )}

        <button onClick={handleClear} disabled={isSimulating} className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 border border-slate-700 px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2 uppercase">
          <Trash2 size={16} /> Limpar
        </button>
        <button onClick={handleSave} disabled={isSimulating} className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 border border-slate-700 px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2 uppercase">
          <Save size={16} /> Salvar
        </button>
        <button onClick={toggleArena2D} disabled={isSimulating} className={`disabled:opacity-50 px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2 uppercase ${showArena ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_15px_rgba(168,85,247,0.3)]' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'}`}>
          <Activity size={16} /> Arena 2D
        </button>
        {!isSimulating ? (
          <button 
            onClick={handleSimulate} 
            disabled={pyodideStatus === 'loading'}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-50 text-white px-5 py-2 rounded-lg font-bold text-sm transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)] flex items-center gap-2 active:scale-95 uppercase cursor-pointer disabled:cursor-not-allowed"
          >
            <Play size={16} className="fill-current" /> Simular
          </button>
        ) : (
          <button onClick={handleStop} className="bg-red-600 hover:bg-red-500 text-white px-5 py-2 rounded-lg font-bold text-sm transition-all shadow-[0_0_15px_rgba(239,68,68,0.3)] flex items-center gap-2 active:scale-95 uppercase animate-pulse cursor-pointer">
            <Square size={16} className="fill-current" /> Parar
          </button>
        )}
      </div>
    </header>
  );
};
export default Toolbar;
