import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Hook para gerenciar a conexão do Digital Twin Bidirecional (SPEC-018, SPEC-018-FIX & SPEC-022)
 * Conecta via WebSocket local com o bridge_esp32, roteia sinais em tempo real e monitora o estado físico.
 */
export const useDigitalTwin = ({ onSensorReport, onLog }) => {
  const [twinStatus, setTwinStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected'
  const [physicalState, setPhysicalState] = useState('unknown'); // 'idle' | 'moving' | 'unknown' (SPEC-022)
  const [lastReading, setLastReading] = useState(null);
  const [deviceInfo, setDeviceInfo] = useState(null);
  
  const wsRef = useRef(null);
  const lastHeartbeatRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);

  const connect = useCallback((wsUrl = 'ws://localhost:8765') => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setTwinStatus('connecting');
    if (onLog) onLog(`[DIGITAL TWIN]: Conectando à ponte de hardware em ${wsUrl}...`);

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setTwinStatus('connected');
        setPhysicalState('idle');
        lastHeartbeatRef.current = Date.now();
        if (onLog) onLog(`🟢 [DIGITAL TWIN]: Hardware físico conectado e sincronizado!`);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          lastHeartbeatRef.current = Date.now();

          if (data.type === 'twin:status') {
            setDeviceInfo(data);
            if (data.physical_state) {
              setPhysicalState(data.physical_state);
            }
          } else if (data.type === 'twin:physical_state') {
            setPhysicalState(data.state || 'unknown');
          } else if (data.type === 'twin:sensor_report') {
            setLastReading(data);
            if (onSensorReport && typeof data.pin === 'number' && typeof data.value === 'number') {
              onSensorReport(data.pin, data.value);
            }
          } else if (data.type === 'twin:sensor_error' || data.type === 'twin:error') {
            if (onLog) {
              const pinInfo = data.pin !== undefined ? ` (pino ${data.pin})` : '';
              const msgInfo = data.message ? `: ${data.message}` : '';
              onLog(`⚠️ [DIGITAL TWIN]: Erro de leitura de sensor físico${pinInfo}${msgInfo}`);
            }
          }
        } catch (e) {
          console.error("Erro ao processar telemetria do Digital Twin:", e);
        }
      };

      ws.onclose = () => {
        setTwinStatus('disconnected');
        setPhysicalState('unknown');
        wsRef.current = null;
      };

      ws.onerror = () => {
        setTwinStatus('disconnected');
        setPhysicalState('unknown');
        if (wsRef.current) {
          wsRef.current.close();
        }
      };

    } catch (e) {
      setTwinStatus('disconnected');
      setPhysicalState('unknown');
      console.error("Falha ao criar WebSocket do Digital Twin:", e);
    }
  }, [onSensorReport, onLog]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setTwinStatus('disconnected');
    setPhysicalState('unknown');
    if (onLog) onLog(`⚪ [DIGITAL TWIN]: Desconectado do hardware físico.`);
  }, [onLog]);

  const sendActuatorCommand = useCallback((pin, value, mode = 'pwm') => {
    const p = Number(pin);
    const v = Number(value);
    if (!Number.isFinite(p) || !Number.isFinite(v)) {
      console.error(`[DIGITAL TWIN]: comando rejeitado — pin ou value inválido (pin=${pin}, value=${value})`);
      return;
    }
    const clampedValue = mode === 'pwm' ? Math.max(0, Math.min(255, v)) : (v ? 1 : 0);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const payload = {
        type: 'twin:actuator_command',
        pin: p,
        value: clampedValue,
        mode: mode,
        timestamp: Date.now()
      };
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Monitor de Fail-Safe: Se passar mais de 3000ms sem sinal, marca como desconectado (P-7)
  useEffect(() => {
    const interval = setInterval(() => {
      if (twinStatus === 'connected') {
        const elapsed = Date.now() - lastHeartbeatRef.current;
        if (elapsed >= 3000) {
          setTwinStatus('disconnected');
          setPhysicalState('unknown');
          if (onLog) onLog(`🔴 [DIGITAL TWIN]: Perda de sinal do hardware (> 3s). Revertendo para simulação local.`);
          if (wsRef.current) {
            wsRef.current.close();
          }
        } else if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          // Envia ping de heartbeat
          wsRef.current.send(JSON.stringify({ type: 'twin:ping', timestamp: Date.now() }));
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [twinStatus, onLog]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return {
    twinStatus,
    physicalState,
    lastReading,
    deviceInfo,
    connect,
    disconnect,
    sendActuatorCommand
  };
};

export default useDigitalTwin;
