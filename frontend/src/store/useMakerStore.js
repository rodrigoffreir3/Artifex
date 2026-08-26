import { create } from 'zustand';
import { validateSensorValue, validateDigitalValue } from '../utils/validation';
import { getRangeForPin } from '../config/pinDefaults';

export const useMakerStore = create((set, get) => ({
  socket: null,
  motors: { left: 0, right: 0 },

  activeProjectId: null,
  setSocket: (wsInstance) => set({ socket: wsInstance }),
  setActiveProjectId: (id) => set({ activeProjectId: id }),

  updateMotorState: (side, pwmValue) => set((state) => ({
    motors: { ...state.motors, [side]: pwmValue }
  })),

  sendAnalogSignal: (pin, rawValue, type = 'gpio_input') => {
    const { socket, activeProjectId } = get();
    
    const { min, max } = getRangeForPin(pin);
    const cleanValue = validateSensorValue(rawValue, min, max);

    if (socket && socket.readyState === WebSocket.OPEN) {
      const payloadString = `PIN_${pin}_A_${cleanValue}`;
      
      const message = {
        project_id: activeProjectId,
        type: type,
        payload: payloadString
      };

      socket.send(JSON.stringify(message));
    } else {
      console.warn('[Zustand] WebSocket não conectado. Sinal analógico descartado do socket:', pin, cleanValue);
    }
  },

  sendDigitalSignal: (pin, value, type = 'gpio_input') => {
    const { socket, activeProjectId } = get();
    const cleanValue = validateDigitalValue(value);

    if (socket && socket.readyState === WebSocket.OPEN) {
      const payloadString = `PIN_${pin}_D_${cleanValue}`;
      
      const message = {
        project_id: activeProjectId,
        type: type,
        payload: payloadString
      };

      socket.send(JSON.stringify(message));
    } else {
      console.warn('[Zustand] WebSocket não conectado. Sinal digital descartado do socket:', pin, cleanValue);
    }
  }
}));
