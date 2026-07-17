import React, { useState } from 'react';

export const PIRPanel = ({ node, onClose, onToggleChange }) => {
  const [detected, setDetected] = useState(false);

  const handleToggle = () => {
    const nextState = !detected;
    setDetected(nextState);
    onToggleChange(nextState ? 1 : 0);
  };

  return (
    <div className="absolute top-4 right-4 bg-slate-900/95 backdrop-blur-md border border-slate-750 p-4 rounded-xl shadow-2xl z-40 w-64 text-slate-200 select-none animate-in fade-in slide-in-from-top-4 duration-200 font-sans">
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-xs font-black uppercase tracking-wider text-slate-200">Ajuste PIR</span>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors text-[9px] font-bold uppercase bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded border border-slate-700">Fechar</button>
      </div>
      
      <div className="bg-slate-950/50 border border-white/5 rounded-lg p-3 flex flex-col gap-2">
        <div className="text-[10px] text-slate-400 font-mono font-bold uppercase">{node.data.label}</div>
        <div className="flex justify-between items-center mt-2">
          <span className="text-xs text-slate-300 font-bold uppercase">Movimento</span>
          <button 
            onClick={handleToggle}
            className={`px-4 py-2 rounded-lg font-mono text-xs font-black transition-all ${
              detected 
                ? 'bg-red-500/20 text-red-400 border border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]' 
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {detected ? 'DETECTADO' : 'NENHUM'}
          </button>
        </div>
      </div>
    </div>
  );
};
export default PIRPanel;
