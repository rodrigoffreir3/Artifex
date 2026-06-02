import { create } from 'zustand';
import { validateSensorValue } from '../utils/validation';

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
    
    // Validate value assuming HC-SR04 bounds (2.0 to 400.0 cm)
    // For a generic component we could pass bounds, but fixing to HC-SR04 for this phase.
    const cleanValue = validateSensorValue(rawValue, 2.0, 400.0);

    if (socket && socket.readyState === WebSocket.OPEN) {
      const payloadString = `PIN_${pin}_A_${cleanValue}`;
      
      const message = {
        project_id: activeProjectId || 1, // dinâmico da store de acordo com o projeto autenticado do usuário
        type: type,
        payload: payloadString
      };

      socket.send(JSON.stringify(message));
    } else {
      console.warn('[Zustand] WebSocket not connected. Payload not sent: ', `PIN_${pin}_A_${cleanValue}`);
    }
  }
}));
