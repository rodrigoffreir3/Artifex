import React, { useState } from 'react';

export const SensorControlPanel = ({ node, onClose, onSliderChange }) => {
  const [val, setVal] = useState(20.0);

  const handleSlider = (value) => {
    setVal(value);
    onSliderChange(value);
  };

  return (
    <div className="absolute top-4 right-4 bg-slate-900/95 backdrop-blur-md border border-slate-750 p-4 rounded-xl shadow-2xl z-40 w-64 text-slate-200 select-none animate-in fade-in slide-in-from-top-4 duration-200 font-sans">
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-xs font-black uppercase tracking-wider text-slate-200">Ajuste de Sensor</span>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors text-[9px] font-bold uppercase bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded border border-slate-700">Fechar</button>
      </div>
      
      <div className="bg-slate-950/50 border border-white/5 rounded-lg p-3 flex flex-col gap-2">
        <div className="text-[10px] text-slate-400 font-mono font-bold uppercase">{node.data.label}</div>
        <div className="flex justify-between items-end mt-1">
          <span className="text-[9px] text-slate-500 font-mono uppercase">Distância</span>
          <span className="text-lg font-black font-mono text-emerald-400">{parseFloat(val).toFixed(1)} <span className="text-xs text-slate-400 font-normal">cm</span></span>
        </div>
        
        <input 
           type="range" 
           min="2.0" 
           max="400.0" 
           step="0.1" 
           value={val}
           onChange={(e) => handleSlider(e.target.value)}
           className="w-full h-1.5 bg-emerald-950 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400 mt-2"
        />
        <div className="flex justify-between text-[7px] text-slate-500 font-mono font-bold uppercase mt-1">
          <span>2.0 cm</span>
          <span>400.0 cm</span>
        </div>
      </div>
    </div>
  );
};
export default SensorControlPanel;
