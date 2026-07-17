import React from 'react';
import * as Icons from 'lucide-react';

export const TabButton = ({ tab, activeTab, onSelect, onClose }) => {
  const IconComponent = Icons[tab.icon] || Icons.HelpCircle;
  const isActive = activeTab === tab.id;

  return (
    <div 
      onClick={() => onSelect(tab.id)}
      className={`group relative flex items-center gap-2 px-4 py-2 border-r border-slate-800 cursor-pointer select-none font-mono text-xs uppercase transition-all duration-150 ${
        isActive 
          ? 'bg-slate-900 text-emerald-400 font-bold border-b-2 border-b-emerald-500' 
          : 'bg-slate-950 text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
      }`}
    >
      <IconComponent size={14} className={isActive ? 'text-emerald-400' : 'text-slate-500'} />
      <span>{tab.label}</span>
      
      {tab.closable && (
        <button 
          onClick={(e) => {
            e.stopPropagation();
            onClose(tab.id);
          }}
          className="ml-2 text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity duration-150 rounded hover:bg-slate-800 p-0.5"
          title="Fechar aba"
        >
          <Icons.X size={10} />
        </button>
      )}
    </div>
  );
};
export default TabButton;
