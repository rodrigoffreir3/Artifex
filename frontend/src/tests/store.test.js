import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useMakerStore } from '../store/useMakerStore';

describe('useMakerStore', () => {
  beforeEach(() => {
    useMakerStore.setState({ socket: null, activeProjectId: null });
  });

  it('should format and send the correct Universal Signal Protocol payload for analog values', () => {
    const mockSend = vi.fn();
    const mockSocket = {
      readyState: WebSocket.OPEN,
      send: mockSend,
    };

    useMakerStore.getState().setSocket(mockSocket);
    useMakerStore.getState().setActiveProjectId(1);
    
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

  it('should format and send correct Universal Signal Protocol for digital values', () => {
    const mockSend = vi.fn();
    const mockSocket = {
      readyState: WebSocket.OPEN,
      send: mockSend,
    };

    useMakerStore.getState().setSocket(mockSocket);
    useMakerStore.getState().setActiveProjectId(42);
    
    const store = useMakerStore.getState();
    store.sendDigitalSignal(14, 1);
    
    expect(mockSend).toHaveBeenCalledTimes(1);
    
    const expectedPayload = JSON.stringify({
      project_id: 42,
      type: "gpio_input",
      payload: "PIN_14_D_1"
    });
    
    expect(mockSend).toHaveBeenCalledWith(expectedPayload);
  });

  it('should not send signal with undefined project_id', () => {
    const mockSend = vi.fn();
    const mockSocket = {
      readyState: WebSocket.OPEN,
      send: mockSend,
    };

    useMakerStore.getState().setSocket(mockSocket);
    // Note: activeProjectId is null (not set)

    const store = useMakerStore.getState();
    store.sendDigitalSignal(14, 1);

    expect(mockSend).toHaveBeenCalledTimes(1);
    const sentData = JSON.parse(mockSend.mock.calls[0][0]);
    expect(sentData.project_id).toBeNull();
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
