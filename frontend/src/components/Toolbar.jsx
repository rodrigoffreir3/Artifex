import React from 'react';
import { 
  Trash2, 
  Save, 
  Play, 
  Square, 
  LayoutGrid, 
  Zap, 
  Code2, 
  Activity, 
  Box,
  Cpu,
  Radio,
  Wifi
} from 'lucide-react';
import { useMakerStore } from '../store/useMakerStore';

const WORKSPACE_TOOLS = [
  { id: 'bancada', label: 'Bancada', icon: LayoutGrid, shortDesc: 'Circuitos' },
  { id: 'events', label: 'Folha de Eventos', icon: Zap, shortDesc: 'Construct 3' },
  { id: 'code', label: 'Editor Monaco', icon: Code2, shortDesc: 'Python' },
  { id: 'arena2d', label: 'Arena 2D', icon: Activity, shortDesc: 'Física' },
  { id: 'arena3d', label: 'Arena 3D', icon: Box, shortDesc: '3D STL' },
];

export const Toolbar = ({
  token,
  usernameState,
  myProjects,
  isSimulating,
  pyodideStatus,
  twinStatus,
  physicalState = 'unknown',
  handleToggleTwin,
  activeTab,
  openTab,
  handleClear,
  handleSave,
  handleCommission,
  handleSimulate,
  handleStop,
  handleLogout
}) => {
  const activeProjectId = useMakerStore(s => s.activeProjectId);
  const setActiveProjectId = useMakerStore(s => s.setActiveProjectId);

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900 flex justify-between items-center px-6 z-20 shrink-0 uppercase">
      {/* Lado Esquerdo: Logo & Seletor de Projetos */}
      <div className="flex items-center gap-5">
        <h1 className="text-xl font-black text-white flex items-center gap-2 tracking-tighter">
          <span>ARTI<span className="text-emerald-500">FEX</span></span>
          <span className="px-2 py-0.5 text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded font-bold tracking-widest uppercase">Studio Premium</span>
        </h1>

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

      {/* Centro: Navegação Rápida entre Ferramentas (Construct 3, Monaco, Arenas) */}
      <nav className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800/80 shadow-inner">
        {WORKSPACE_TOOLS.map(tool => {
          const Icon = tool.icon;
          const isActive = activeTab === tool.id;
          return (
            <button
              key={tool.id}
              onClick={() => openTab(tool.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
              }`}
              title={`Alternar para ${tool.label} (${tool.shortDesc})`}
            >
              <Icon size={14} className={isActive ? 'text-emerald-400' : 'text-slate-400'} />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lado Direito: Ações (Limpar, Salvar, Simular, Usuário) */}
      <div className="flex gap-3 items-center">
        {token && (
          <div className="flex items-center gap-2 mr-1">
            <span className="text-[10px] font-mono font-bold tracking-widest text-slate-400 bg-slate-800/60 border border-slate-700/40 rounded px-2.5 py-1.5">
              👤 {usernameState}
            </span>
            <button 
              onClick={handleLogout}
              className="text-[10px] font-black uppercase text-red-400 hover:text-red-300 bg-red-950/20 border border-red-500/10 hover:border-red-500/30 px-2.5 py-1.5 rounded transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              Sair
            </button>
          </div>
        )}

        <button onClick={handleClear} disabled={isSimulating} className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 border border-slate-700 px-3.5 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-1.5 uppercase cursor-pointer">
          <Trash2 size={14} /> Limpar
        </button>
        <button onClick={handleSave} disabled={isSimulating} className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 border border-slate-700 px-3.5 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-1.5 uppercase cursor-pointer">
          <Save size={14} /> Salvar
        </button>

        {/* Botão Digital Twin (SPEC-018) */}
        <button
          onClick={handleToggleTwin}
          className={`px-3 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-1.5 uppercase cursor-pointer border ${
            twinStatus === 'connected'
              ? 'bg-emerald-950/60 border-emerald-500/80 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.3)] animate-pulse'
              : twinStatus === 'connecting'
              ? 'bg-amber-950/60 border-amber-500/80 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
          }`}
          title={
            twinStatus === 'connected'
              ? "Digital Twin Ativo: Sincronizando sensores e atuadores com o ESP32 em tempo real"
              : "Clique para conectar a ponte do Digital Twin (ESP32 via Serial/WS)"
          }
        >
          <Radio size={14} className={twinStatus === 'connected' ? 'text-emerald-400' : 'text-slate-400'} />
          <span>
            {twinStatus === 'connected'
              ? `Twin Online (${physicalState.toUpperCase()})`
              : twinStatus === 'connecting'
              ? 'Conectando...'
              : 'Twin Offline'}
          </span>
        </button>

        <button 
          onClick={handleCommission} 
          disabled={isSimulating}
          className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 hover:border-indigo-400 px-3.5 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-1.5 uppercase cursor-pointer shadow-[0_0_12px_rgba(99,102,241,0.15)] active:scale-95 disabled:opacity-50"
          title="Comissionar código validado para hardware físico (ESP32 / Raspberry Pi)"
        >
          <Cpu size={14} className="text-indigo-400" /> Comissionar
        </button>

        {!isSimulating ? (
          <button 
            onClick={handleSimulate} 
            disabled={pyodideStatus === 'loading'}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-50 text-white px-4 py-2 rounded-lg font-bold text-xs transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)] flex items-center gap-1.5 active:scale-95 uppercase cursor-pointer disabled:cursor-not-allowed"
          >
            <Play size={14} className="fill-current" /> Simular
          </button>
        ) : (
          <button onClick={handleStop} className="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-xs transition-all shadow-[0_0_15px_rgba(239,68,68,0.3)] flex items-center gap-1.5 active:scale-95 uppercase animate-pulse cursor-pointer">
            <Square size={14} className="fill-current" /> Parar
          </button>
        )}
      </div>
    </header>
  );
};
export default Toolbar;
