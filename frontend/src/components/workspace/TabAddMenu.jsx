import React, { useState, useRef, useEffect } from 'react';
import { Plus, Activity, Box, Zap, Code2 } from 'lucide-react';

const TAB_CATALOG_OPTIONS = [
  { id: 'arena2d', label: 'Arena 2D', icon: Activity, desc: 'Simulação física 2D' },
  { id: 'arena3d', label: 'Arena 3D', icon: Box, desc: 'Validação dimensional STL' },
  { id: 'events', label: 'Folha de Eventos', icon: Zap, desc: 'Lógica Construct' },
  { id: 'code', label: 'Editor', icon: Code2, desc: 'Código Python' },
];

export const TabAddMenu = ({ openTabs, onAdd }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const availableOptions = TAB_CATALOG_OPTIONS.filter(
    opt => !openTabs.some(t => t.id === opt.id)
  );

  return (
    <div className="relative flex items-center h-full px-2" ref={menuRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors duration-150 active:scale-95 border border-slate-700"
        title="Abrir ferramenta"
      >
        <Plus size={14} />
      </button>

      {isOpen && (
        <div className="absolute left-2 top-full mt-1 w-56 bg-slate-900 border border-slate-800 rounded-lg shadow-2xl z-50 overflow-hidden py-1 animate-in fade-in slide-in-from-top-1 duration-100">
          <div className="px-3 py-1.5 border-b border-slate-800 text-[9px] font-bold text-slate-500 uppercase tracking-wider font-mono">
            Ferramentas
          </div>
          {availableOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500 font-mono italic">
              Todas abertas
            </div>
          ) : (
            availableOptions.map(opt => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    onAdd(opt.id);
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 text-slate-200 hover:text-emerald-400 transition-colors flex items-center gap-3"
                >
                  <Icon size={14} className="text-slate-400 group-hover:text-emerald-400" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold font-mono uppercase">{opt.label}</span>
                    <span className="text-[9px] text-slate-500">{opt.desc}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
export default TabAddMenu;
