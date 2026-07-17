import { create } from 'zustand';
import { validateSensorValue, validateDigitalValue } from '../utils/validation';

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
    
    // Validate value assuming LDR/DHT11/HC-SR04 bounds
    // Since HC-SR04 bounds are 2-400 and LDR bounds are 0-1023, let's clamp based on pin or generic range.
    // Spec says: LDR range 0-1023, DHT11 range -40 to 80, HC-SR04 range 2 to 400.
    // Let's check which component is on the pin or just pass generic min/max or specific bounds.
    let minVal = 0.0;
    let maxVal = 1023.0;
    const pinNum = Number(pin);
    if (pinNum === 11) { // HC-SR04
      minVal = 2.0;
      maxVal = 400.0;
    } else if (pinNum === 12) { // LDR
      minVal = 0.0;
      maxVal = 1023.0;
    } else if (pinNum === 13) { // DHT11
      minVal = -40.0;
      maxVal = 80.0;
    }

    const cleanValue = validateSensorValue(rawValue, minVal, maxVal);

    if (socket && socket.readyState === WebSocket.OPEN) {
      const payloadString = `PIN_${pin}_A_${cleanValue}`;
      
      const message = {
        project_id: activeProjectId,
        type: type,
        payload: payloadString
      };

      socket.send(JSON.stringify(message));
    } else {
      console.warn('[Zustand] WebSocket not connected. Payload not sent: ', `PIN_${pin}_A_${cleanValue}`);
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
      console.warn('[Zustand] WebSocket não conectado. Sinal descartado:', pin, cleanValue);
    }
  }
}));
