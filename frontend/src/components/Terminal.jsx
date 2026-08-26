import React from 'react';
import { Terminal as TerminalIcon } from 'lucide-react';

export const Terminal = ({ logs, isSimulating, logEndRef }) => {
  return (
    <div className="flex flex-col h-[30%] bg-[#0d1117] border-t border-slate-800 shrink-0">
      <div className="h-8 bg-slate-900 flex items-center justify-between px-4 text-slate-400 text-[10px] font-bold tracking-widest uppercase shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <TerminalIcon size={12} className="text-slate-400" /> Console Output
        </div>
        {isSimulating && <span className="text-emerald-500 animate-pulse">Running...</span>}
      </div>
      <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-slate-300 space-y-1 select-text">
        {logs.map((logStr, index) => (
          <div key={index} className="wrap-break-word select-text">
            <span className="text-slate-500 mr-2 select-text">
              {new Date().toLocaleTimeString('pt-BR', { hour12: false })}
            </span>
            <span className={`whitespace-pre-wrap select-text ${logStr.includes('ERRO') || logStr.includes('🔴') ? 'text-red-400' : logStr.includes('🟢') || logStr.includes('✅') ? 'text-emerald-400' : logStr.includes('HW') ? 'text-blue-300' : 'text-slate-300'}`}>
              {logStr}
            </span>
          </div>
        ))}
        <div ref={logEndRef} />
      </div>
    </div>
  );
};
export default Terminal;
