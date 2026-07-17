import React from 'react';
import { PIN_DEFAULTS } from '../config/pinDefaults';

export const EventSheet = ({ events, setEvents }) => {

  const updateCondition = (evtId, condId, field, value) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        conditions: evt.conditions.map(c => c.id === condId ? { ...c, [field]: value } : c)
      };
    }));
  };

  const addCondition = (evtId) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        conditions: [...evt.conditions, { id: "cond_" + Date.now(), type: "analog", pin: 12, op: "<", value: 500 }]
      };
    }));
  };

  const deleteCondition = (evtId, condId) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        conditions: evt.conditions.filter(c => c.id !== condId)
      };
    }));
  };

  const updateAction = (evtId, actId, field, value) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        actions: evt.actions.map(a => a.id === actId ? { ...a, [field]: value } : a)
      };
    }));
  };

  const addAction = (evtId) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        actions: [...evt.actions, { id: "act_" + Date.now(), type: "digital-write", pin: 13, value: 1 }]
      };
    }));
  };

  const deleteAction = (evtId, actId) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id !== evtId) return evt;
      return {
        ...evt,
        actions: evt.actions.filter(a => a.id !== actId)
      };
    }));
  };

  const addEvent = () => {
    setEvents(prev => [
      ...prev,
      {
        id: "evt_" + Date.now(),
        conditions: [{ id: "cond_" + Date.now(), type: "always" }],
        actions: [{ id: "act_" + Date.now(), type: "print", value: '"Sua mensagem"' }]
      }
    ]);
  };

  const deleteEvent = (evtId) => {
    if (window.confirm("Remover este evento da folha?")) {
      setEvents(prev => prev.filter(evt => evt.id !== evtId));
    }
  };

  // Drag and drop HTML5
  const handleDragStart = (e, index) => {
    e.dataTransfer.setData('text/plain', index);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'), 10);
    if (isNaN(sourceIndex) || sourceIndex === targetIndex) return;

    const list = [...events];
    const [removed] = list.splice(sourceIndex, 1);
    list.splice(targetIndex, 0, removed);
    setEvents(list);
  };

  return (
    <div className="flex-1 p-3 overflow-y-auto bg-slate-950/40 select-none font-sans space-y-4 max-h-[100%]">
      {events.map((evt, idx) => (
        <div 
          key={evt.id} 
          draggable
          onDragStart={(e) => handleDragStart(e, idx)}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, idx)}
          className="border border-slate-800/80 rounded-xl overflow-hidden bg-slate-900/40 backdrop-blur-sm shadow-lg flex flex-col relative group cursor-grab active:cursor-grabbing transition-all hover:border-slate-700"
        >
          {/* Cabeçalho do evento */}
          <div className="bg-slate-900/60 px-3 py-1.5 border-b border-slate-800/80 flex justify-between items-center text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">
            <span>Evento #{idx + 1} (Arraste para reordenar)</span>
            <button 
              onClick={() => deleteEvent(evt.id)} 
              className="text-red-400 hover:text-red-300 transition-colors opacity-0 group-hover:opacity-100 flex items-center gap-1 font-mono uppercase bg-red-950/20 px-1.5 py-0.5 rounded border border-red-900/30 cursor-pointer"
            >
              Deletar
            </button>
          </div>

          {/* Grid de Condição -> Ação */}
          <div className="flex w-full min-h-[90px]">
            {/* SE (Condição) */}
            <div className="w-[45%] bg-slate-950/15 border-r border-slate-800/80 p-3 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <span className="text-[8px] font-black tracking-widest text-amber-500 uppercase">SE (Condição)</span>
                {evt.conditions.map(c => (
                  <div key={c.id} className="bg-slate-950/40 border border-slate-850 p-2 rounded-lg flex items-center justify-between gap-1.5 text-xs">
                    <div className="flex flex-col gap-1.5 w-full">
                      <select 
                        value={c.type} 
                        onChange={(e) => {
                          const type = e.target.value;
                          let defaultPin = 12;
                          let defaultVal = 500;
                          if (type === 'digital') { defaultPin = 14; defaultVal = 1; }
                          else if (type === 'timer') { defaultPin = 0; defaultVal = 500; }
                          updateCondition(evt.id, c.id, 'type', type);
                          updateCondition(evt.id, c.id, 'pin', defaultPin);
                          updateCondition(evt.id, c.id, 'value', defaultVal);
                        }}
                        className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-full focus:outline-none"
                      >
                        <option value="always">Sempre</option>
                        <option value="timer">A cada N ms</option>
                        <option value="analog">Leitura Analógica</option>
                        <option value="digital">Leitura Digital</option>
                      </select>

                      {c.type !== 'always' && c.type !== 'timer' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[8px] text-slate-500 font-mono">Pino:</span>
                          <select
                            value={c.pin || 12}
                            onChange={(e) => updateCondition(evt.id, c.id, 'pin', parseInt(e.target.value))}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none"
                          >
                            {Object.entries(PIN_DEFAULTS).map(([k, p]) => (
                              <option key={k} value={p}>{k} ({p})</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {c.type === 'analog' && (
                        <div className="flex items-center gap-1">
                          <select 
                            value={c.op || '<'} 
                            onChange={(e) => updateCondition(evt.id, c.id, 'op', e.target.value)}
                            className="bg-slate-800 border border-slate-700 text-[10px] font-mono text-emerald-400 rounded px-1 py-0.5 focus:outline-none font-bold"
                          >
                            <option value="<">&lt;</option>
                            <option value="<=">&lt;=</option>
                            <option value=">">&gt;</option>
                            <option value=">=">&gt;=</option>
                            <option value="==">==</option>
                          </select>
                          <input 
                            type="number" 
                            value={c.value !== undefined ? c.value : 500} 
                            onChange={(e) => updateCondition(evt.id, c.id, 'value', parseFloat(e.target.value) || 0)}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-14 text-center focus:outline-none font-mono"
                          />
                        </div>
                      )}

                      {c.type === 'digital' && (
                        <select 
                          value={c.value} 
                          onChange={(e) => updateCondition(evt.id, c.id, 'value', parseInt(e.target.value))}
                          className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none font-bold"
                        >
                          <option value={1}>HIGH (1)</option>
                          <option value={0}>LOW (0)</option>
                        </select>
                      )}

                      {c.type === 'timer' && (
                        <div className="flex items-center gap-1">
                          <input 
                            type="number" 
                            value={c.value || 500} 
                            onChange={(e) => updateCondition(evt.id, c.id, 'value', parseInt(e.target.value) || 0)}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-14 text-center focus:outline-none font-mono"
                          />
                          <span className="text-[8px] text-slate-500 uppercase font-mono">ms</span>
                        </div>
                      )}
                    </div>
                    <button 
                      onClick={() => deleteCondition(evt.id, c.id)} 
                      className="text-slate-500 hover:text-red-400 transition-colors p-0.5 cursor-pointer font-bold"
                      title="Deletar Condição"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => addCondition(evt.id)} 
                className="text-[8px] font-black uppercase text-slate-400 hover:text-emerald-400 transition-colors self-start border border-dashed border-slate-700/60 px-1.5 py-0.5 rounded hover:border-emerald-500/40 cursor-pointer"
              >
                + Condição
              </button>
            </div>

            {/* ENTÃO (Ação) */}
            <div className="w-[55%] p-3 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <span className="text-[8px] font-black tracking-widest text-blue-400 uppercase">ENTÃO (Ação)</span>
                {evt.actions.map(a => (
                  <div key={a.id} className="bg-slate-950/40 border border-slate-850 p-2 rounded-lg flex items-center justify-between gap-1.5 text-xs">
                    <div className="flex flex-col gap-1.5 w-full">
                      <select 
                        value={a.type} 
                        onChange={(e) => {
                          const type = e.target.value;
                          let defaultPin = 13;
                          let defaultVal = 1;
                          if (type === 'analog-write') { defaultPin = 9; defaultVal = 128; }
                          else if (type === 'pwm-write') { defaultPin = 15; defaultVal = 180; }
                          else if (type === 'wait-ms') { defaultPin = 0; defaultVal = 500; }
                          else if (type === 'print') { defaultPin = 0; defaultVal = '"Mensagem"'; }
                          updateAction(evt.id, a.id, 'type', type);
                          updateAction(evt.id, a.id, 'pin', defaultPin);
                          updateAction(evt.id, a.id, 'value', defaultVal);
                        }}
                        className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-full focus:outline-none"
                      >
                        <option value="digital-write">Setar Digital (Write)</option>
                        <option value="analog-write">Setar Analógica (Write)</option>
                        <option value="pwm-write">PWM Write</option>
                        <option value="wait-ms">Aguardar (Sleep)</option>
                        <option value="print">Imprimir Log</option>
                      </select>

                      {a.type !== 'wait-ms' && a.type !== 'print' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[8px] text-slate-500 font-mono">Pino:</span>
                          <select
                            value={a.pin || 13}
                            onChange={(e) => updateAction(evt.id, a.id, 'pin', parseInt(e.target.value))}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none"
                          >
                            {Object.entries(PIN_DEFAULTS).map(([k, p]) => (
                              <option key={k} value={p}>{k} ({p})</option>
                            ))}
                          </select>
                        </div>
                      )}
                      
                      <div className="flex items-center gap-1.5">
                        {a.type === "digital-write" ? (
                          <select 
                            value={a.value} 
                            onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value))}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none font-bold"
                          >
                            <option value={1}>LIGAR (HIGH)</option>
                            <option value={0}>DESLIGAR (LOW)</option>
                          </select>
                        ) : a.type === "print" ? (
                          <input 
                            type="text" 
                            value={a.value} 
                            onChange={(e) => updateAction(evt.id, a.id, 'value', e.target.value)}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-2 py-0.5 w-full focus:outline-none font-mono"
                            placeholder='"Sua mensagem"'
                          />
                        ) : a.type === "wait-ms" ? (
                          <div className="flex items-center gap-1">
                            <input 
                              type="number" 
                              value={a.value || 500} 
                              onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value) || 0)}
                              className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-16 text-center focus:outline-none font-mono"
                            />
                            <span className="text-[8px] text-slate-500 uppercase font-mono">ms</span>
                          </div>
                        ) : a.type === "pwm-write" ? (
                          <div className="flex flex-col gap-1 w-full">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[8px] text-slate-500 font-mono">Valor:</span>
                              <input 
                                type="range" 
                                min="0" 
                                max="255" 
                                value={a.value !== undefined ? a.value : 180} 
                                onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value))}
                                className="w-full accent-emerald-500 h-1 rounded appearance-none bg-slate-800"
                              />
                              <span className="text-[8px] font-mono text-emerald-400 font-bold bg-slate-950/60 px-1 rounded border border-white/5 w-6 text-center">{a.value}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[8px] text-slate-500 font-mono">Duty %:</span>
                              <input 
                                type="number" 
                                min="0"
                                max="100"
                                value={a.duty !== undefined ? a.duty : 50} 
                                onChange={(e) => updateAction(evt.id, a.id, 'duty', parseInt(e.target.value) || 0)}
                                className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-10 text-center focus:outline-none font-mono"
                              />
                            </div>
                          </div>
                        ) : (
                          // analog-write
                          <div className="flex items-center gap-1.5 w-full">
                            <input 
                              type="range" 
                              min="0" 
                              max="1023" 
                              value={a.value !== undefined ? a.value : 128} 
                              onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value))}
                              className="w-full accent-emerald-500 h-1 rounded appearance-none bg-slate-800"
                            />
                            <span className="text-[8px] font-mono text-emerald-400 font-bold bg-slate-950/60 px-1 rounded border border-white/5 w-8 text-center">{a.value}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => deleteAction(evt.id, a.id)} 
                      className="text-slate-500 hover:text-red-400 transition-colors p-0.5 cursor-pointer font-bold"
                      title="Deletar Ação"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => addAction(evt.id)} 
                className="text-[8px] font-black uppercase text-slate-400 hover:text-emerald-400 transition-colors self-start border border-dashed border-slate-700/60 px-1.5 py-0.5 rounded hover:border-emerald-500/40 cursor-pointer"
              >
                + Ação
              </button>
            </div>
          </div>
        </div>
      ))}

      <button 
        onClick={addEvent} 
        className="w-full bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-dashed border-emerald-500/30 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 hover:scale-[1.01] active:scale-[0.99] shadow-inner mb-4 cursor-pointer"
      >
        + Adicionar Novo Evento
      </button>
    </div>
  );
};
export default EventSheet;
