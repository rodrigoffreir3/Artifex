import React from 'react';
import { Cpu } from 'lucide-react';

export const HardwareRenderer = ({ label, isHigh, pwmValue = 0, imageUrl = null, onSliderChange }) => {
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
