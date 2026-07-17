import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Cpu, Zap, Activity, Server } from 'lucide-react';

export const Sidebar = () => {
  const [components, setComponents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`http://${window.location.hostname}:5000/components`)
      .then(response => {
        setComponents(response.data);
        setLoading(false);
      })
      .catch(error => {
        console.error("Erro ao buscar catálogo:", error);
        setLoading(false);
      });
  }, []);

  const onDragStart = (event, nodeType, label, icon, imageUrl, footprint) => {
    event.dataTransfer.setData('application/reactflow', JSON.stringify({ nodeType: 'maker', label, icon, imageUrl, footprint }));
    event.dataTransfer.effectAllowed = 'move';
  };

  const getStyleByCategory = (category) => {
    const cat = category.toLowerCase();
    if (cat === 'board') return { Icon: Cpu, colorClass: 'text-emerald-400', borderClass: 'border-emerald-500/30 hover:border-emerald-500', typeStr: 'board', iconStr: 'cpu' };
    if (cat === 'actuator') return { Icon: Zap, colorClass: 'text-red-400', borderClass: 'border-red-500/30 hover:border-red-500', typeStr: 'actuator', iconStr: 'zap' };
    if (cat === 'sensor') return { Icon: Activity, colorClass: 'text-amber-400', borderClass: 'border-amber-500/30 hover:border-amber-500', typeStr: 'sensor', iconStr: 'activity' };
    return { Icon: Server, colorClass: 'text-blue-400', borderClass: 'border-blue-500/30 hover:border-blue-500', typeStr: 'default', iconStr: 'server' };
  };

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 p-4 flex flex-col gap-4 shadow-xl z-10 overflow-y-auto shrink-0 font-sans">
      <div className="mb-2">
        <h2 className="text-white font-black tracking-widest uppercase text-sm mb-1">Catálogo Real</h2>
        <p className="text-slate-500 text-[10px] uppercase font-bold italic">Sim-to-Real Engine</p>
      </div>
      {loading ? (
        <div className="text-slate-500 text-xs text-center mt-10 animate-pulse font-mono tracking-tighter uppercase">Buscando Hardware...</div>
      ) : (
        components.map((comp) => {
          const { Icon, colorClass, borderClass, typeStr, iconStr } = getStyleByCategory(comp.category);
          return (
            <div
              key={comp.id}
              className={`bg-slate-800 hover:bg-slate-700 border ${borderClass} p-3 rounded-lg cursor-grab active:cursor-grabbing transition-all flex flex-col gap-2 group`}
              onDragStart={(e) => onDragStart(e, typeStr, comp.name, iconStr, comp.image_url, comp.footprint)}
              draggable
            >
              <div className="flex items-center gap-3">
                <Icon className={`${colorClass} group-hover:scale-110 transition-transform`} size={20} />
                <span className="text-slate-200 text-sm font-bold">{comp.name}</span>
              </div>
              {comp.spec_sheet && (
                <div className="text-[9px] font-mono text-slate-500 bg-slate-950/50 px-2 py-1 rounded border border-white/5 uppercase">
                  {comp.spec_sheet.vcc ? `VCC: ${comp.spec_sheet.vcc}V` : ''}
                  {comp.spec_sheet.logic ? ` | Logic: ${comp.spec_sheet.logic}V` : ''}
                </div>
              )}
            </div>
          );
        })
      )}
    </aside>
  );
};
export default Sidebar;
