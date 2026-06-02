import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import axios from 'axios';
import ReactFlow, {
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Cpu, Zap, Activity, Server, Play, Code2, Save, Terminal, Square, Trash2 } from 'lucide-react';
import Editor from '@monaco-editor/react';
import { useMakerStore } from './store/useMakerStore';
import { useWebSocket } from './hooks/useWebSocket';
import PhysicsArena from './components/PhysicsArena';
import AuthModal from './components/AuthModal';

// Configura o interceptor global do Axios para incluir o JWT em todas as requisições (SPEC-006)
axios.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('maker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// --- RENDERIZADOR DE HARDWARE PREMIUM ---
// 🔥 ALTERAÇÃO 1: pwmValue adicionado como prop (padrão 0)
// Usado pelo LED para animar brilho proporcional ao duty cycle (0–255)
const HardwareRenderer = ({ label, isHigh, pwmValue = 0, imageUrl = null, onSliderChange }) => {
  const name = label ? label.toUpperCase() : '';

  // 1. HC-SR04 (Ultrassônico)
  if (name.includes('HC-SR04') || name.includes('ULTRASSÔNICO') || name.includes('SENSOR')) {
    return (
      <div className="flex flex-col justify-start items-center relative p-1 bg-slate-900/40 rounded border border-slate-800 shadow-md">
        <img src={imageUrl || "/sensor_ultrassonico_hc_sr04.svg"} className="w-28 h-auto select-none pointer-events-none filter drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" alt="HC-SR04" />
        
        {/* Slider for HC-SR04 Simulator */}
        <div className="mt-2 w-[90%] flex flex-col items-center z-50 transform pointer-events-auto">
          <input 
             type="range" 
             min="2.0" 
             max="400.0" 
             step="0.1" 
             defaultValue={20.0}
             onChange={(e) => onSliderChange && onSliderChange(e.target.value)}
             className="w-full h-1 bg-emerald-950 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400"
             title="Distância (cm)"
          />
          <span className="text-[7px] text-emerald-400 font-mono font-bold mt-1 tracking-widest uppercase">Distância (cm)</span>
        </div>
      </div>
    );
  }

  // 2. Arduino Uno R3
  if (name.includes('ARDUINO') || name.includes('UNO')) {
    return (
      <div className="relative group">
        <img src={imageUrl || "/arduino_uno.svg"} className="w-40 h-auto select-none pointer-events-none filter drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)] transition-transform hover:scale-105 duration-200" alt="Arduino Uno R3" />
        <span className="absolute bottom-1 right-2 text-[8px] font-mono text-emerald-400/80 bg-slate-950/60 px-1 rounded border border-emerald-500/20">UNO R3</span>
      </div>
    );
  }

  // 3. Servo Motor SG90
  if (name.includes('SERVO') || name.includes('SG90')) {
    return (
      <div className="relative flex flex-col items-center">
        <img 
          src={imageUrl || "/micro_servo_sg90.svg"} 
          className={`w-20 h-auto select-none pointer-events-none filter drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)] transition-transform duration-300 ${isHigh ? 'rotate-45' : 'rotate-0'}`} 
          alt="Servo SG90"
        />
        <span className="text-[8px] text-slate-400 font-mono mt-1">Servo SG90</span>
      </div>
    );
  }

  // 4. LED
  if (name.includes('LED')) {
    const intensity = pwmValue > 0 ? pwmValue / 255 : (isHigh ? 1 : 0);
    const glowRadius = Math.round(35 * intensity);
    const glowAlpha = (Math.round(intensity * 100) / 100).toFixed(2);
    const isActive = isHigh || pwmValue > 0;

    return (
      <div className="relative flex flex-col items-center">
        <img src={imageUrl || "/led_vermelho.svg"} className="w-12 h-auto select-none pointer-events-none filter drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" alt="LED" />
        
        {/* Glow effect overlayed right on the LED bulb coordinates in Fritzing SVG */}
        {isActive && (
          <div 
            className="absolute top-[4px] w-6 h-6 rounded-full transition-all duration-75 mix-blend-screen pointer-events-none"
            style={{
              background: `radial-gradient(circle, rgba(239,68,68,1) 0%, rgba(239,68,68,0.4) 40%, rgba(239,68,68,0) 70%)`,
              boxShadow: `0 0 ${glowRadius}px ${glowRadius/2}px rgba(239,68,68,${glowAlpha})`,
              opacity: 0.5 + intensity * 0.5,
            }}
          />
        )}
      </div>
    );
  }

  // 5. Motor DC
  if (name.includes('MOTOR DC') || name.includes('MOTOR')) {
    return (
      <div className="relative flex flex-col items-center">
        <img 
          src={imageUrl || "/motor_dc.svg"} 
          className="w-24 h-auto select-none pointer-events-none filter drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" 
          alt="Motor DC"
        />
        <span className="text-[8px] text-slate-400 font-mono mt-1">Motor DC</span>
      </div>
    );
  }

  // 6. Protoboard
  if (name.includes('PROTOBOARD') || name.includes('BREADBOARD')) {
    return (
      <div className="relative">
        <img src={imageUrl || "/protoboard.svg"} className="w-72 h-auto select-none pointer-events-none filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]" alt="Protoboard" />
      </div>
    );
  }

  // Fallback para itens genéricos ou com URLs específicas
  if (imageUrl) {
    return (
      <div className="relative flex flex-col items-center">
        <img src={imageUrl} className="w-20 h-auto select-none pointer-events-none filter drop-shadow-[0_4px_6px_rgba(0,0,0,0.4)]" alt={label} />
        <span className="text-[8px] text-slate-400 font-mono mt-1">{label}</span>
      </div>
    );
  }

  // Fallback padrão
  return (
    <div className={`w-20 h-20 rounded shadow-lg border-2 flex items-center justify-center flex-col transition-colors ${isHigh ? 'bg-emerald-800 border-emerald-500' : 'bg-slate-800 border-slate-600'}`}>
      <Cpu size={32} className={isHigh ? 'text-emerald-300' : 'text-slate-400'} />
      <span className="text-[10px] text-center mt-2 font-bold px-1 text-slate-300">{label}</span>
    </div>
  );
};

const NodeIcon = ({ iconName }) => {
  const iconProps = { size: 16, className: "shrink-0" };
  switch (iconName) {
    case 'cpu': return <Cpu {...iconProps} className="text-emerald-400" />;
    case 'server': return <Server {...iconProps} className="text-blue-400" />;
    case 'zap': return <Zap {...iconProps} className="text-red-400" />;
    case 'activity': return <Activity {...iconProps} className="text-amber-400" />;
    default: return <Server {...iconProps} className="text-slate-400" />;
  }
};

// 🔥 ALTERAÇÃO 3: MakerNode passa pwmValue pro HardwareRenderer com Handles invisíveis/neon (Fase 2)
const MakerNode = ({ data }) => {
  const isHigh = data.isHigh || false;
  const pwmValue = data.pwmValue || 0;
  const burned = data.burned || false;
  const label = data.label ? data.label.toUpperCase() : '';

  const isArduino = label.includes("ARDUINO") || label.includes("UNO");
  const isLED = label.includes("LED");
  const isSensor = label.includes("HC-SR04") || label.includes("ULTRASSÔNICO") || label.includes("SENSOR");
  const isServo = label.includes("SERVO") || label.includes("SG90");
  const isMotor = label.includes("MOTOR DC") || label.includes("MOTOR");

  const commonGlowStyle = "!w-2 !h-2 !bg-emerald-400 !border !border-emerald-600 !shadow-[0_0_6px_#10b981] opacity-0 group-hover:opacity-100 hover:!scale-125 transition-all z-20 pointer-events-auto";
  const sourceGlowStyle = "!w-2 !h-2 !bg-emerald-500 !border !border-emerald-700 !shadow-[0_0_6px_#10b981] opacity-0 group-hover:opacity-100 hover:!scale-125 transition-all z-20 pointer-events-auto";

  // 1. Caso ARDUINO UNO
  if (isArduino) {
    const topPins = [
      { id: "D13", left: "26%" },
      { id: "D12", left: "31%" },
      { id: "D11", left: "36%" },
      { id: "D10", left: "41%" },
      { id: "D9", left: "46%" },
      { id: "D8", left: "51%" },
      { id: "D7", left: "58%" },
      { id: "D6", left: "63%" },
      { id: "D5", left: "68%" },
      { id: "D4", left: "73%" },
      { id: "D3", left: "78%" },
      { id: "D2", left: "83%" },
      { id: "D1", left: "88%" },
      { id: "D0", left: "93%" }
    ];
    const bottomPins = [
      { id: "3.3V", left: "30%" },
      { id: "5V", left: "35%" },
      { id: "GND1", left: "40%" },
      { id: "GND2", left: "45%" },
      { id: "Vin", left: "50%" },
      { id: "A0", left: "60%" },
      { id: "A1", left: "65%" },
      { id: "A2", left: "70%" },
      { id: "A3", left: "75%" },
      { id: "A4", left: "80%" },
      { id: "A5", left: "85%" }
    ];

    return (
      <div className="relative group cursor-pointer flex justify-center items-center">
        {/* Pinos Digitais (Topo) */}
        {topPins.map(pin => (
          <Handle
            key={pin.id}
            id={pin.id}
            type="source"
            position={Position.Top}
            style={{ left: pin.left, top: '22%' }}
            className={sourceGlowStyle}
            title={`Pino Digital ${pin.id}`}
          />
        ))}

        {/* Pinos de Energia e Analógicos (Base) */}
        {bottomPins.map(pin => (
          <Handle
            key={pin.id}
            id={pin.id}
            type="source"
            position={Position.Bottom}
            style={{ left: pin.left, bottom: '26%' }}
            className={sourceGlowStyle}
            title={`Pino ${pin.id}`}
          />
        ))}

        <HardwareRenderer 
          label={data.label} 
          isHigh={isHigh} 
          pwmValue={pwmValue} 
          imageUrl={data.imageUrl}
        />

        <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none border border-slate-700 z-30">
          {data.label}
        </div>
      </div>
    );
  }

  // 2. Caso LED
  if (isLED) {
    return (
      <div className={`relative group cursor-pointer flex justify-center items-center ${burned ? 'brightness-50 grayscale shadow-[0_0_20px_#ef4444] border-2 border-red-500 rounded-2xl animate-pulse' : ''}`}>
        <Handle
          id="anode"
          type="target"
          position={Position.Bottom}
          style={{ left: '42%', bottom: '4%' }}
          className={commonGlowStyle}
          title="Anodo (+)"
        />
        <Handle
          id="cathode"
          type="target"
          position={Position.Bottom}
          style={{ left: '58%', bottom: '4%' }}
          className={commonGlowStyle}
          title="Catodo (-)"
        />
        
        <HardwareRenderer 
          label={data.label} 
          isHigh={isHigh} 
          pwmValue={pwmValue} 
          imageUrl={data.imageUrl}
        />

        {burned && (
          <div className="absolute inset-0 flex items-center justify-center text-3xl animate-bounce z-40 select-none pointer-events-none">
            💥💨
          </div>
        )}
      </div>
    );
  }

  // 3. Caso SENSOR HC-SR04
  if (isSensor) {
    return (
      <div className={`relative group cursor-pointer flex justify-center items-center ${burned ? 'brightness-50 grayscale shadow-[0_0_20px_#ef4444] border-2 border-red-500 rounded-2xl animate-pulse' : ''}`}>
        <Handle
          id="VCC"
          type="target"
          position={Position.Bottom}
          style={{ left: '32%', bottom: '4%' }}
          className={commonGlowStyle}
          title="VCC"
        />
        <Handle
          id="TRIG"
          type="target"
          position={Position.Bottom}
          style={{ left: '44%', bottom: '4%' }}
          className={commonGlowStyle}
          title="TRIG"
        />
        <Handle
          id="ECHO"
          type="target"
          position={Position.Bottom}
          style={{ left: '56%', bottom: '4%' }}
          className={commonGlowStyle}
          title="ECHO"
        />
        <Handle
          id="GND"
          type="target"
          position={Position.Bottom}
          style={{ left: '68%', bottom: '4%' }}
          className={commonGlowStyle}
          title="GND"
        />

        <HardwareRenderer 
          label={data.label} 
          isHigh={isHigh} 
          pwmValue={pwmValue} 
          imageUrl={data.imageUrl}
          onSliderChange={data.onSliderChange}
        />

        {burned && (
          <div className="absolute inset-0 flex items-center justify-center text-3xl animate-bounce z-40 select-none pointer-events-none">
            💥💨
          </div>
        )}
      </div>
    );
  }

  // 4. Caso SERVO SG90
  if (isServo) {
    return (
      <div className="relative group cursor-pointer flex justify-center items-center">
        <Handle
          id="PWM"
          type="target"
          position={Position.Bottom}
          style={{ left: '35%', bottom: '4%' }}
          className={commonGlowStyle}
          title="Sinal PWM"
        />
        <Handle
          id="VCC"
          type="target"
          position={Position.Bottom}
          style={{ left: '50%', bottom: '4%' }}
          className={commonGlowStyle}
          title="VCC (5V)"
        />
        <Handle
          id="GND"
          type="target"
          position={Position.Bottom}
          style={{ left: '65%', bottom: '4%' }}
          className={commonGlowStyle}
          title="GND"
        />

        <HardwareRenderer 
          label={data.label} 
          isHigh={isHigh} 
          pwmValue={pwmValue} 
          imageUrl={data.imageUrl}
        />
      </div>
    );
  }

  // 5. Caso MOTOR DC
  if (isMotor) {
    return (
      <div className="relative group cursor-pointer flex justify-center items-center">
        <Handle
          id="M+"
          type="target"
          position={Position.Bottom}
          style={{ left: '40%', bottom: '4%' }}
          className={commonGlowStyle}
          title="Pino Positivo (+)"
        />
        <Handle
          id="M-"
          type="target"
          position={Position.Bottom}
          style={{ left: '60%', bottom: '4%' }}
          className={commonGlowStyle}
          title="Pino Negativo (-)"
        />

        <HardwareRenderer 
          label={data.label} 
          isHigh={isHigh} 
          pwmValue={pwmValue} 
          imageUrl={data.imageUrl}
        />
      </div>
    );
  }

  // 6. Caso Genérico (Fallback)
  return (
    <div className="relative group cursor-pointer flex justify-center items-center">
      <Handle 
        type="target" 
        position={Position.Top} 
        className="!w-2.5 !h-2.5 !bg-emerald-400 !border !border-emerald-600 !shadow-[0_0_8px_#10b981] opacity-0 group-hover:opacity-100 hover:!scale-125 transition-all z-20 pointer-events-auto" 
      />

      <HardwareRenderer 
        label={data.label} 
        isHigh={isHigh} 
        pwmValue={pwmValue} 
        imageUrl={data.imageUrl}
      />

      <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none border border-slate-700 z-30">
        {data.label}
      </div>

      <Handle 
        type="source" 
        position={Position.Bottom} 
        className="!w-2.5 !h-2.5 !bg-emerald-500 !border !border-emerald-700 !shadow-[0_0_8px_#10b981] opacity-0 group-hover:opacity-100 hover:!scale-125 transition-all z-20 pointer-events-auto" 
      />
    </div>
  );
};

const initialNodeTypes = { maker: MakerNode };

const Sidebar = () => {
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

  const onDragStart = (event, nodeType, label, icon, imageUrl) => {
    event.dataTransfer.setData('application/reactflow', JSON.stringify({ nodeType: 'maker', label, icon, imageUrl }));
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
              onDragStart={(e) => onDragStart(e, typeStr, comp.name, iconStr, comp.image_url)}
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

// --- PAINEL DE CONTROLE DE SENSORES FLUTUANTE ---
// Clicar no Sensor HC-SR04 abre este painel na bancada para simular o obstáculo em tempo real (Fase 3)
const SensorControlPanel = ({ node, onClose, onSliderChange }) => {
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

// --- TRANSPILADOR DE EVENTOS PARA PYTHON (Fase Tática III) ---
const transpileEventsToPython = (events) => {
  let py = `# Código autogerado pela Folha de Eventos (Estilo Construct 3)
import RPi.GPIO as GPIO
import time

PINO_MOTOR_ESQ = 9
PINO_MOTOR_DIR = 10
PINO_LED = 13
PINO_ULTRASSONICO = 11
PINO_PIR = 14

print("Iniciando controle por Folha de Eventos...")

while True:
    try:
        # Leituras constantes de Sensores
        distancia = analogRead(11)
        presenca = digitalRead(14)
        
`;

  events.forEach((evt, idx) => {
    if (evt.conditions.length === 0) return;

    // Constrói a linha de condição
    const condLines = evt.conditions.map(c => {
      let op = "<";
      if (c.type === "greater") op = ">";
      if (c.type === "greater_or_equal") op = ">=";
      if (c.type === "less_or_equal") op = "<=";
      if (c.type === "equal") op = "==";
      
      if (c.target === "sensor") {
        return `distancia ${op} ${c.value}`;
      } else if (c.target === "pir") {
        return `presenca == ${c.value}`;
      }
      return "True";
    });

    const pythonCondition = condLines.join(" and ");
    py += `        # Evento ${idx + 1}\n`;
    py += `        if ${pythonCondition}:\n`;

    if (evt.actions.length === 0) {
      py += `            pass\n`;
    } else {
      evt.actions.forEach(a => {
        if (a.target === "motor_left") {
          py += `            analogWrite(9, ${a.value})  # Motor Esquerdo = ${a.value}\n`;
        } else if (a.target === "motor_right") {
          py += `            analogWrite(10, ${a.value})  # Motor Direito = ${a.value}\n`;
        } else if (a.target === "led") {
          py += `            digitalWrite(13, ${a.value})  # LED Vermelho = ${a.value === 1 ? 'LIGADO' : 'DESLIGADO'}\n`;
        } else if (a.target === "print") {
          py += `            print(${a.value})  # Imprimir log do usuário\n`;
        } else if (a.target === "sleep") {
          py += `            time.sleep(${a.value})  # Esperar ${a.value} segundos\n`;
        }
      });
    }
    py += `\n`;
  });

  py += `        time.sleep(0.1)
    except KeyboardInterrupt:
        break
`;

  return py;
};

// --- COMPONENTE INTERATIVO DA FOLHA DE EVENTOS (Estilo Construct 3) ---
const EventSheet = ({ events, setEvents }) => {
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
        conditions: [...evt.conditions, { id: "cond_" + Date.now(), target: "sensor", type: "less", value: 60.0 }]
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
        actions: [...evt.actions, { id: "act_" + Date.now(), target: "motor_left", value: 150 }]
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
        conditions: [{ id: "cond_" + Date.now(), target: "sensor", type: "less", value: 50.0 }],
        actions: [{ id: "act_" + Date.now(), target: "motor_left", value: 0 }]
      }
    ]);
  };

  const deleteEvent = (evtId) => {
    if (window.confirm("Remover este evento da folha?")) {
      setEvents(prev => prev.filter(evt => evt.id !== evtId));
    }
  };

  return (
    <div className="flex-1 p-3 overflow-y-auto bg-slate-950/40 select-none font-sans space-y-4 max-h-[100%]">
      {events.map((evt, idx) => (
        <div key={evt.id} className="border border-slate-800/80 rounded-xl overflow-hidden bg-slate-900/40 backdrop-blur-sm shadow-lg flex flex-col relative group animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Cabeçalho do evento */}
          <div className="bg-slate-900/60 px-3 py-1.5 border-b border-slate-800/80 flex justify-between items-center text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">
            <span>Evento #{idx + 1}</span>
            <button 
              onClick={() => deleteEvent(evt.id)} 
              className="text-red-400 hover:text-red-300 transition-colors opacity-0 group-hover:opacity-100 flex items-center gap-1 font-mono uppercase bg-red-950/20 px-1.5 py-0.5 rounded border border-red-900/30"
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
                        value={c.target} 
                        onChange={(e) => {
                          const target = e.target.value;
                          const val = target === 'pir' ? 1 : 60.0;
                          setEvents(prev => prev.map(ev => {
                            if (ev.id !== evt.id) return ev;
                            return {
                              ...ev,
                              conditions: ev.conditions.map(cond => cond.id === c.id ? { ...cond, target, value: val, type: target === 'pir' ? 'equal' : 'less' } : cond)
                            };
                          }));
                        }}
                        className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-full focus:outline-none"
                      >
                        <option value="sensor">Ultrassônico (Pino 11)</option>
                        <option value="pir">Presença PIR (Pino 14)</option>
                      </select>
                      <div className="flex items-center gap-1">
                        {c.target === "pir" ? (
                          <>
                            <select 
                              value={c.value} 
                              onChange={(e) => updateCondition(evt.id, c.id, 'value', parseInt(e.target.value))}
                              className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none font-bold"
                            >
                              <option value={1}>MOVIMENTO</option>
                              <option value={0}>NENHUM</option>
                            </select>
                          </>
                        ) : (
                          <>
                            <select 
                              value={c.type} 
                              onChange={(e) => updateCondition(evt.id, c.id, 'type', e.target.value)}
                              className="bg-slate-800 border border-slate-700 text-[10px] font-mono text-emerald-400 rounded px-1 py-0.5 focus:outline-none font-bold"
                            >
                              <option value="less">&lt;</option>
                              <option value="less_or_equal">&lt;=</option>
                              <option value="greater">&gt;</option>
                              <option value="greater_or_equal">&gt;=</option>
                            </select>
                            <input 
                              type="number" 
                              value={c.value} 
                              onChange={(e) => updateCondition(evt.id, c.id, 'value', parseFloat(e.target.value) || 0)}
                              className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-10 text-center focus:outline-none font-mono"
                            />
                            <span className="text-[8px] text-slate-500 uppercase font-mono">cm</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => deleteCondition(evt.id, c.id)} 
                      className="text-slate-500 hover:text-red-400 transition-colors p-0.5"
                      title="Deletar Condição"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => addCondition(evt.id)} 
                className="text-[8px] font-black uppercase text-slate-400 hover:text-emerald-400 transition-colors self-start border border-dashed border-slate-700/60 px-1.5 py-0.5 rounded hover:border-emerald-500/40"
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
                        value={a.target} 
                        onChange={(e) => {
                          const target = e.target.value;
                          let val = 150;
                          if (target === 'led') val = 1;
                          else if (target === 'sleep') val = 1.0;
                          else if (target === 'print') val = '"Detectado!"';
                          setEvents(prev => prev.map(ev => {
                            if (ev.id !== evt.id) return ev;
                            return {
                              ...ev,
                              actions: ev.actions.map(act => act.id === a.id ? { ...act, target, value: val } : act)
                            };
                          }));
                        }}
                        className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-full focus:outline-none"
                      >
                        <option value="motor_left">Motor Esquerdo (Pino 9)</option>
                        <option value="motor_right">Motor Direito (Pino 10)</option>
                        <option value="led">LED Vermelho (Pino 13)</option>
                        <option value="print">Imprimir Mensagem</option>
                        <option value="sleep">Esperar Segundos</option>
                      </select>
                      
                      <div className="flex items-center gap-1.5">
                        {a.target === "led" ? (
                          <select 
                            value={a.value} 
                            onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value))}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 focus:outline-none font-bold"
                          >
                            <option value={1}>LIGAR</option>
                            <option value={0}>DESLIGAR</option>
                          </select>
                        ) : a.target === "print" ? (
                          <input 
                            type="text" 
                            value={a.value} 
                            onChange={(e) => updateAction(evt.id, a.id, 'value', e.target.value)}
                            className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-2 py-0.5 w-full focus:outline-none font-mono"
                            placeholder='"Sua mensagem"'
                          />
                        ) : a.target === "sleep" ? (
                          <div className="flex items-center gap-1">
                            <input 
                              type="number" 
                              step="0.1"
                              min="0"
                              value={a.value} 
                              onChange={(e) => updateAction(evt.id, a.id, 'value', parseFloat(e.target.value) || 0)}
                              className="bg-slate-800 border border-slate-700 text-[10px] text-slate-200 rounded px-1 py-0.5 w-12 text-center focus:outline-none font-mono"
                            />
                            <span className="text-[8px] text-slate-500 uppercase font-mono">segundos</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 w-full">
                            <input 
                              type="range" 
                              min="0" 
                              max="255" 
                              value={a.value} 
                              onChange={(e) => updateAction(evt.id, a.id, 'value', parseInt(e.target.value))}
                              className="w-full accent-emerald-500 h-1 rounded appearance-none bg-slate-800"
                            />
                            <span className="text-[8px] font-mono text-emerald-400 font-bold bg-slate-950/60 px-1 rounded border border-white/5 w-6 text-center">{a.value}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => deleteAction(evt.id, a.id)} 
                      className="text-slate-500 hover:text-red-400 transition-colors p-0.5"
                      title="Deletar Ação"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => addAction(evt.id)} 
                className="text-[8px] font-black uppercase text-slate-400 hover:text-emerald-400 transition-colors self-start border border-dashed border-slate-700/60 px-1.5 py-0.5 rounded hover:border-emerald-500/40"
              >
                + Ação
              </button>
            </div>
          </div>
        </div>
      ))}

      <button 
        onClick={addEvent} 
        className="w-full bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-dashed border-emerald-500/30 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 hover:scale-[1.01] active:scale-[0.99] shadow-inner mb-4"
      >
        + Adicionar Novo Evento
      </button>
    </div>
  );
};

// --- MOTOR DE VALIDAÇÃO ELÉTRICA (BURNING & SHORT-CIRCUITS) ---
const checkElectricalFaults = (nodes, edges, setNodes, setLogs, isSimulating, setIsSimulating, socketRef, activeProjectId) => {
  let hasShortCircuit = false;
  let burnedNodeIds = new Set();
  let logMsgs = [];

  edges.forEach(edge => {
    // 1. Curto-Circuito: Ligação direta entre energia e terra
    const isPower = edge.sourceHandle === "5V" || edge.sourceHandle === "3.3V";
    const isGnd = edge.targetHandle === "GND1" || edge.targetHandle === "GND2" || edge.targetHandle === "GND" || edge.targetHandle === "cathode";
    
    // Curto no microcontrolador (VCC direto no GND do próprio Arduino)
    if (isPower && (edge.targetHandle === "GND1" || edge.targetHandle === "GND2") && edge.source === edge.target) {
      hasShortCircuit = true;
      logMsgs.push("💥 [CURTO-CIRCUITO]: Conexão direta detectada entre VCC e GND na placa! Simulação suspensa para proteção física.");
    }

    // 2. LED Queimado por Sobretensão (Conexão direta de 5V ao Anodo do LED)
    if (edge.sourceHandle === "5V" && edge.targetHandle === "anode") {
      burnedNodeIds.add(edge.target);
      logMsgs.push("💥 [SOBRETENSÃO]: LED Vermelho queimou por excesso de corrente! Conectar o pino 5V diretamente ao Anodo sem um Resistor limitador queima a peça.");
    }

    // 3. Polarização Inversa no Sensor HC-SR04
    const isArduinoGnd = edge.sourceHandle === "GND1" || edge.sourceHandle === "GND2";
    if (isArduinoGnd && edge.targetHandle === "VCC") {
      burnedNodeIds.add(edge.target);
      logMsgs.push("💥 [POLARIDADE INVERSA]: O Sensor HC-SR04 foi danificado! Ligar o terminal GND da placa na entrada VCC do sensor queima a peça.");
    }
  });

  if (logMsgs.length > 0) {
    // Remove mensagens duplicadas nos logs
    setLogs(prev => {
      const uniqueNew = logMsgs.filter(msg => !prev.includes(msg));
      return [...prev, ...uniqueNew];
    });
  }

  if (burnedNodeIds.size > 0 || hasShortCircuit) {
    // Marca os nós correspondentes como danificados (burned: true)
    setNodes(nds => nds.map(node => {
      if (burnedNodeIds.has(node.id)) {
        return { ...node, data: { ...node.data, burned: true } };
      }
      return node;
    }));

    // Se estiver simulando e houver curto, para a simulação na hora!
    if (hasShortCircuit && isSimulating) {
      setIsSimulating(false);
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ project_id: activeProjectId || 1, type: "simulation_stop", payload: "" }));
      }
    }
  } else {
    // Se não houver mais erros nem queimas, limpa o estado burned dos nós
    setNodes(nds => nds.map(node => {
      if (node.data.burned) {
        return { ...node, data: { ...node.data, burned: false } };
      }
      return node;
    }));
  }
};

const MakerStudio = () => {
  const reactFlowWrapper = useRef(null);
  const socketRef = useRef(null);
  const logEndRef = useRef(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);

  const defaultCode = `# Maker Lab Studio
import RPi.GPIO as GPIO
import time

PINO_MOTOR_ESQ = 9
PINO_MOTOR_DIR = 10

print("Robô Online (PWM 0-255)...")
while True:
    time.sleep(0.1)`;

  const [code, setCode] = useState(defaultCode);
  const [logs, setLogs] = useState(["[SISTEMA]: Inicializando Ambiente Maker Lab..."]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [showArena, setShowArena] = useState(false);
  const [selectedSensorNode, setSelectedSensorNode] = useState(null);

  // Estados de Autenticação e Multi-Tenant (SPEC-006)
  const [token, setToken] = useState(sessionStorage.getItem('maker_token') || null);
  const [usernameState, setUsernameState] = useState(sessionStorage.getItem('maker_username') || '');
  const [myProjects, setMyProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  
  // Abas de Código / Eventos dinâmicos estilo Construct 3 (Fase Tática III)
  const [activeRightTab, setActiveRightTab] = useState("events"); // "events" ou "code"
  const [events, setEvents] = useState([
    {
      id: "evt_1",
      conditions: [
        { id: "c1", target: "sensor", type: "less", value: 60.0 }
      ],
      actions: [
        { id: "a1", target: "motor_left", value: 0 },
        { id: "a2", target: "motor_right", value: 0 },
        { id: "a3", target: "led", value: 1 }
      ]
    },
    {
      id: "evt_2",
      conditions: [
        { id: "c2", target: "sensor", type: "greater_or_equal", value: 60.0 }
      ],
      actions: [
        { id: "a4", target: "motor_left", value: 180 },
        { id: "a5", target: "motor_right", value: 180 },
        { id: "a6", target: "led", value: 0 }
      ]
    }
  ]);

  // Transpilador automático Reativo em tempo real
  useEffect(() => {
    const py = transpileEventsToPython(events);
    setCode(py);
  }, [events]);

  const lastClickRef = useRef(0);
  const pin14StateRef = useRef(0);

  const nodeTypes = useMemo(() => initialNodeTypes, []);
  const setSocket = useMakerStore(s => s.setSocket);
  const sendAnalogSignal = useMakerStore(s => s.sendAnalogSignal);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const onWsMessage = useCallback((event) => {
    try {
      const data = JSON.parse(event.data);

      if (data.status === "finished") {
        setIsSimulating(false);
        return;
      }

      // =====================================================
      // 🔥 ALTERAÇÃO 4: Handler gpio_update reescrito
      //
      // Protocolo de Sinais Universal — novos formatos:
      //   [GPIO_ACTION]: PIN {pin}_D_{0|1}
      //   [PWM_ACTION]:  PIN {pin} -> ANALOG {value}
      //   [PWM_ACTION]:  PIN {pin}_PWM_{value}_{duty}
      //
      // Os dois tipos são roteados separadamente para que
      // o React possa animar de formas distintas:
      //   - GPIO_ACTION → liga/desliga (isHigh boolean)
      //   - PWM_ACTION  → brilho/intensidade (pwmValue 0–255)
      // =====================================================
      if (data.status === "gpio_update") {
        const msg = data.message;

        if (msg.startsWith("[GPIO_ACTION]:")) {
          // Formato: [GPIO_ACTION]: PIN 13_D_1
          const match = msg.match(/PIN (\d+)_D_([01])/);
          if (match) {
            const pin = parseInt(match[1]);
            const isHigh = match[2] === "1";

            // Integrando Motores Diff-Drive com Zustand quando usados via porta digital (0 ou 255 máx)
            if (pin === 9) useMakerStore.getState().updateMotorState('left', isHigh ? 255 : 0);
            if (pin === 10) useMakerStore.getState().updateMotorState('right', isHigh ? 255 : 0);

            setNodes((nds) => nds.map((node) => {
              const label = node.data.label ? node.data.label.toUpperCase() : '';
              if (label.includes("LED") || (pin === 15 && label.includes("SERVO"))) {
                return { ...node, data: { ...node.data, isHigh } };
              }
              return node;
            }));
          }

        } else if (msg.startsWith("[PWM_ACTION]:")) {
          // Formato A: [PWM_ACTION]: PIN 9 -> ANALOG 128
          // Formato B: [PWM_ACTION]: PIN 9_PWM_128_50
          const analogMatch = msg.match(/PIN (\d+) -> ANALOG ([\d.]+)/);
          const pwmMatch = msg.match(/PIN (\d+)_PWM_(\d+)_(\d+)/);

          let pin, pwmValue;
          if (analogMatch) {
            pin = parseInt(analogMatch[1]);
            pwmValue = parseFloat(analogMatch[2]);
          } else if (pwmMatch) {
            pin = parseInt(pwmMatch[1]);
            pwmValue = parseInt(pwmMatch[2]);
          }

          // Integrando Motores Diff-Drive com Zustand (Pinos 9 e 10)
          if (pin === 9) useMakerStore.getState().updateMotorState('left', pwmValue);
          if (pin === 10) useMakerStore.getState().updateMotorState('right', pwmValue);

          if (pin !== undefined) {
            setNodes((nds) => nds.map((node) => {
              const label = node.data.label ? node.data.label.toUpperCase() : '';
              // LED com PWM: brilho proporcional ao valor (0–255)
              if (label.includes("LED")) {
                return { ...node, data: { ...node.data, pwmValue, isHigh: pwmValue > 0 } };
              }
              return node;
            }));
          }
        }

        return;
      }

      let prefix = "";
      if (data.status === "stdout") prefix = "[HW]: ";
      else if (data.status === "stderr") prefix = "[ERRO]: ";
      else if (data.status === "system") prefix = "[GO]: ";

      if (data.message && data.message.trim() !== "") {
        setLogs(prev => [...prev, `${prefix}${data.message}`]);
      }
    } catch (e) {
      console.error(e);
    }
  }, [setNodes]);

  const wsUrl = `ws://${window.location.hostname}:8080/ws/lab`;
  socketRef.current = useWebSocket(wsUrl, onWsMessage).current;

  useEffect(() => {
    setSocket(socketRef.current);
  }, [socketRef.current, setSocket]);

  // Carrega a lista de projetos do usuário autenticado (SPEC-006)
  useEffect(() => {
    if (!token) return;

    axios.get(`http://${window.location.hostname}:5000/projects/mine`)
      .then(response => {
        setMyProjects(response.data);
        if (response.data.length > 0 && !activeProjectId) {
          const firstId = response.data[0].id;
          setActiveProjectId(firstId);
          useMakerStore.getState().setActiveProjectId(firstId);
        }
      })
      .catch(error => {
        console.error("Erro ao carregar lista de projetos:", error);
        if (error.response?.status === 401) {
          handleLogout();
        }
      });
  }, [token, activeProjectId]);

  // Carrega o projeto ativo selecionado (SPEC-006)
  useEffect(() => {
    if (!token || !activeProjectId) return;

    axios.get(`http://${window.location.hostname}:5000/project/${activeProjectId}`)
      .then(response => {
        const data = response.data;
        if (data.circuit_data?.nodes) {
          const cleanedNodes = data.circuit_data.nodes.map(n => ({
            ...n,
            type: 'maker',
            style: {}
          }));
          setNodes(cleanedNodes);
          setEdges(data.circuit_data.edges || []);
        } else {
          setNodes([]);
          setEdges([]);
        }
        if (data.code_content) setCode(data.code_content);
        setLogs(prev => [...prev, `[SISTEMA]: Projeto ID ${activeProjectId} carregado com sucesso.`]);
      })
      .catch(error => { 
        console.error("Erro ao carregar projeto ativo:", error); 
        setLogs(prev => [...prev, `[ERRO]: Falha ao carregar o projeto: ${error.response?.data?.message || error.message}`]);
      });
  }, [token, activeProjectId, setNodes, setEdges]);

  const handleLogout = () => {
    sessionStorage.removeItem('maker_token');
    sessionStorage.removeItem('maker_username');
    setToken(null);
    setUsernameState('');
    setMyProjects([]);
    setActiveProjectId(null);
    setNodes([]);
    setEdges([]);
    setLogs(["[SISTEMA]: Sessão encerrada."]);
  };

  const onConnect = useCallback(
    (params) => {
      let wireColor = '#10b981'; // Padrão Verde (Sinal)
      if (params.sourceHandle === '5V' || params.sourceHandle === '3.3V') {
        wireColor = '#ef4444'; // Vermelho (VCC)
      } else if (params.sourceHandle?.startsWith('GND')) {
        wireColor = '#0f172a'; // Preto/Azul escuro (GND)
      }

      setEdges((eds) => addEdge({ 
        ...params, 
        type: 'smoothstep', // 🔥 Fiação ortogonal 90 graus
        animated: true, 
        style: { stroke: wireColor, strokeWidth: 3 } 
      }, eds));
    },
    [setEdges]
  );

  // Monitora conexões elétricas e valida curtos/sobretensões em tempo real
  useEffect(() => {
    checkElectricalFaults(nodes, edges, setNodes, setLogs, isSimulating, setIsSimulating, socketRef, activeProjectId);
  }, [edges, activeProjectId]);

  const onDrop = useCallback((event) => {
    event.preventDefault();
    const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
    const rawData = event.dataTransfer.getData('application/reactflow');
    if (!rawData) return;

    const { nodeType, label, icon, imageUrl } = JSON.parse(rawData);
    const position = reactFlowInstance.screenToFlowPosition({
      x: event.clientX - reactFlowBounds.left,
      y: event.clientY - reactFlowBounds.top,
    });

    const newNode = {
      id: `comp_${Date.now()}`,
      type: nodeType,
      position,
      data: { label, icon, imageUrl, isHigh: false, pwmValue: 0 },
      style: {}
    };
    setNodes((nds) => nds.concat(newNode));
  }, [reactFlowInstance, setNodes]);

  const handleSave = async () => {
    if (!activeProjectId) return;
    try {
      await axios.post(`http://${window.location.hostname}:5000/save`, { project_id: activeProjectId, nodes, edges, code });
      setLogs(prev => [...prev, "[SISTEMA]: 💾 Projeto salvo no SQLite com sucesso!"]);
    } catch (error) {
      setLogs(prev => [...prev, "[ERRO]: Falha ao salvar o projeto."]);
    }
  };

  const handleClear = () => {
    if (window.confirm("Limpar a bancada? Isso removerá as peças não salvas da tela.")) {
      setNodes([]);
      setEdges([]);
      setCode(defaultCode);
      setLogs(["[SISTEMA]: Bancada limpa. Pronto para um novo circuito."]);
    }
  };

  const handleSimulate = async () => {
    if (!activeProjectId) return;
    if (nodes.length === 0) {
      setLogs(prev => [...prev, "[AVISO]: A bancada está vazia. Adicione componentes antes de simular."]);
      return;
    }

    // Validação de pane elétrica preventiva antes de inicializar o subprocesso Python
    const hasPowerFaults = edges.some(edge => 
      (edge.sourceHandle === "5V" || edge.sourceHandle === "3.3V") && 
      (edge.targetHandle === "GND1" || edge.targetHandle === "GND2") && 
      edge.source === edge.target
    );
    const hasBurnedComponents = nodes.some(node => node.data?.burned === true);

    if (hasPowerFaults) {
      setLogs(prev => [...prev, "❌ [BLOQUEIO DE SEGURANÇA]: Não é possível simular. Há um CURTO-CIRCUITO ativo na bancada! Remova a fiação direta entre VCC e GND."]);
      return;
    }
    if (hasBurnedComponents) {
      setLogs(prev => [...prev, "❌ [BLOQUEIO DE SEGURANÇA]: Não é possível simular. Existem componentes danificados/queimados na bancada! Remova as peças avariadas e substitua por novas."]);
      return;
    }

    pin14StateRef.current = 0;

    setIsSimulating(true);
    setLogs(prev => [...prev, "-----------------------------------", "[SISTEMA]: Iniciando rotina de simulação..."]);
    try {
      const response = await axios.post(`http://${window.location.hostname}:5000/simulate`, {
        project_id: activeProjectId,
        command: `Simulação de ${nodes.length} peças`
      });
      setLogs(prev => [...prev, `[CÉREBRO PYTHON]: ✅ Física Aprovada. Nível Lógico: ${response.data.logic_level}`]);
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ project_id: activeProjectId, type: "simulation_start", payload: code }));
      } else {
        setLogs(prev => [...prev, "[ERRO]: WebSocket fechado."]);
        setIsSimulating(false);
      }
    } catch (error) {
      setLogs(prev => [...prev, `[ERRO]: Falha na simulação -> ${error.message}`]);
      setIsSimulating(false);
    }
  };

  const handleStop = () => {
    if (!activeProjectId) return;
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ project_id: activeProjectId, type: "simulation_stop", payload: "" }));
    }
  };

  const onNodeClick = useCallback((event, node) => {
    const label = node.data.label ? node.data.label.toUpperCase() : '';
    if (label.includes("SENSOR") || label.includes("HC-SR04")) {
      setSelectedSensorNode(node);
    } else if (isSimulating && activeProjectId) {
      const now = Date.now();
      if (now - lastClickRef.current < 100) return;
      lastClickRef.current = now;

      pin14StateRef.current = pin14StateRef.current === 0 ? 1 : 0;

      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          project_id: activeProjectId,
          type: "gpio_input",
          payload: `PIN_14_D_${pin14StateRef.current}`
        }));
      }
    }
  }, [isSimulating, activeProjectId]);

  const onPaneClick = useCallback(() => { 
    setSelectedSensorNode(null);
  }, []);

  return (
    <div className="flex flex-col h-screen bg-slate-950 font-sans select-none text-slate-200">
      {!token && (
        <AuthModal onAuthSuccess={(t, u) => { setToken(t); setUsernameState(u); }} />
      )}

      <header className="h-16 border-b border-slate-800 bg-slate-900 flex justify-between items-center px-6 z-20 shrink-0 uppercase">
        <div className="flex items-center gap-6">
          <h1 className="text-xl font-black text-white flex items-center gap-2 tracking-tighter">
            MAKER<span className="text-emerald-500">LAB</span>
            <span className="px-2 py-0.5 text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded font-bold tracking-widest uppercase">Studio Premium</span>
          </h1>

          {/* Seletor de Projetos Multi-Tenant (SPEC-006) */}
          {token && myProjects.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 font-mono text-xs">
              <span className="text-slate-500 uppercase font-black text-[9px] tracking-widest">Projeto:</span>
              <select 
                value={activeProjectId || ''} 
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setActiveProjectId(val);
                  useMakerStore.getState().setActiveProjectId(val);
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
          <button onClick={() => setShowArena(s => !s)} disabled={isSimulating} className={`disabled:opacity-50 px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2 uppercase ${showArena ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_15px_rgba(168,85,247,0.3)]' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'}`}>
            <Activity size={16} /> Arena 2D
          </button>
          {!isSimulating ? (
            <button onClick={handleSimulate} className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-lg font-bold text-sm transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)] flex items-center gap-2 active:scale-95 uppercase">
              <Play size={16} className="fill-current" /> Simular
            </button>
          ) : (
            <button onClick={handleStop} className="bg-red-600 hover:bg-red-500 text-white px-5 py-2 rounded-lg font-bold text-sm transition-all shadow-[0_0_15px_rgba(239,68,68,0.3)] flex items-center gap-2 active:scale-95 uppercase animate-pulse">
              <Square size={16} className="fill-current" /> Parar
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <Sidebar />

        <div className="flex-1 w-full h-full flex relative">
          <div className={`h-full relative transition-all duration-300 ease-in-out ${showArena ? 'w-1/2' : 'w-full'}`} ref={reactFlowWrapper}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onInit={setReactFlowInstance}
              onDrop={onDrop}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
              nodeTypes={nodeTypes}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              snapToGrid={true}
              snapGrid={[15, 15]}
              fitView
            >
              <Background color="#475569" gap={20} size={2} variant="dots" className="bg-[#0f172a]" />
              <Controls className="bg-slate-800 border-slate-700 fill-emerald-500" />
              <MiniMap nodeColor="#10b981" maskColor="rgba(15, 23, 42, 0.8)" className="bg-slate-800 border border-slate-700 rounded-lg" />
            </ReactFlow>

            {selectedSensorNode && (
              <SensorControlPanel 
                node={selectedSensorNode}
                onClose={() => setSelectedSensorNode(null)}
                onSliderChange={(val) => sendAnalogSignal(selectedSensorNode.data.pin || 11, val)}
              />
            )}
          </div>
          
          {showArena && (
            <div className="w-1/2 h-full z-10 border-l border-slate-800 bg-slate-950">
              <PhysicsArena nodes={nodes} />
            </div>
          )}
        </div>

        <div className="w-112.5 border-l border-slate-800 flex flex-col shrink-0 z-10 shadow-2xl bg-slate-900">
          <div className="flex flex-col h-[60%] border-b border-slate-800">
            {/* Header com Abas Estilo Construct 3 */}
            <div className="h-10 bg-slate-900 flex items-center justify-between px-4 border-b border-slate-800 shrink-0">
              <div className="flex gap-2">
                <button 
                  onClick={() => setActiveRightTab("events")} 
                  className={`text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${activeRightTab === 'events' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  <Zap size={12} /> Folha de Eventos
                </button>
                <button 
                  onClick={() => setActiveRightTab("code")} 
                  className={`text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${activeRightTab === 'code' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  <Code2 size={12} /> Código Python
                </button>
              </div>
              <span className="text-[8px] font-mono text-slate-500 uppercase font-black tracking-tighter">Construct Engine</span>
            </div>

            {/* Conteúdo Dinâmico da Aba selecionada */}
            <div className="flex-1 bg-[#1e1e1e] overflow-hidden flex flex-col">
              {activeRightTab === "events" ? (
                <EventSheet events={events} setEvents={setEvents} />
              ) : (
                <Editor 
                  height="100%" 
                  defaultLanguage="python" 
                  theme="vs-dark" 
                  value={code} 
                  onChange={setCode} 
                  options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: "Fira Code, monospace" }} 
                />
              )}
            </div>
          </div>
          <div className="flex flex-col h-[40%] bg-[#0d1117]">
            <div className="h-8 bg-slate-900 flex items-center justify-between px-4 text-slate-400 text-[10px] font-bold tracking-widest uppercase shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2"><Terminal size={12} className="text-slate-400" /> Console Output</div>
              {isSimulating && <span className="text-emerald-500 animate-pulse">Running...</span>}
            </div>
            <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-slate-300 space-y-1">
              {logs.map((logStr, index) => (
                <div key={index} className="wrap-break-word">
                  <span className="text-slate-500 mr-2">{new Date().toLocaleTimeString('pt-BR', { hour12: false })}</span>
                  <span className={`whitespace-pre-wrap ${logStr.includes('ERRO') || logStr.includes('🔴') ? 'text-red-400' : logStr.includes('🟢') || logStr.includes('✅') ? 'text-emerald-400' : logStr.includes('HW') ? 'text-blue-300' : 'text-slate-300'}`}>
                    {logStr}
                  </span>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ReactFlowProvider>
      <MakerStudio />
    </ReactFlowProvider>
  );
}