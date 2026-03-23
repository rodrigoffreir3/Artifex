import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useMakerStore } from '../store/useMakerStore';

describe('useMakerStore', () => {
  beforeEach(() => {
    useMakerStore.setState({ socket: null });
  });

  it('should format and send the correct Universal Signal Protocol payload for analog values', () => {
    const mockSend = vi.fn();
    const mockSocket = {
      readyState: WebSocket.OPEN,
      send: mockSend,
    };

    useMakerStore.getState().setSocket(mockSocket);
    
    const store = useMakerStore.getState();
    store.sendAnalogSignal(11, 15.44); // 15.44 will be validated to 15.4
    
    expect(mockSend).toHaveBeenCalledTimes(1);
    
    const expectedPayload = JSON.stringify({
      project_id: 1,
      type: "gpio_input",
      payload: "PIN_11_A_15.4"
    });
    
    expect(mockSend).toHaveBeenCalledWith(expectedPayload);
  });

  it('should not crash if socket is closed or null', () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = useMakerStore.getState();
    
    // No socket
    expect(() => store.sendAnalogSignal(11, 50.0)).not.toThrow();
    
    // Closed socket
    const closedSocket = { readyState: WebSocket.CLOSED, send: vi.fn() };
    store.setSocket(closedSocket);
    store.sendAnalogSignal(11, 50.0);
    
    expect(closedSocket.send).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    
    consoleSpy.mockRestore();
  });
});
