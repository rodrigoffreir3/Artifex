import React from 'react';
import { Handle, Position } from 'reactflow';
import { HardwareRenderer } from './HardwareRenderer';

export const MakerNode = ({ data }) => {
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

export default MakerNode;
