import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDigitalTwin } from '../hooks/useDigitalTwin';

class MockWebSocket {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.sent = [];
    MockWebSocket.instances.push(this);
  }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = MockWebSocket.CLOSED; this.onclose?.(); }
  simulateOpen() { this.readyState = MockWebSocket.OPEN; this.onopen?.(); }
  simulateMessage(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
}
MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSED = 3;

beforeEach(() => {
  MockWebSocket.instances = [];
  global.WebSocket = MockWebSocket;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('useDigitalTwin — comportamento real (SPEC-018, SPEC-018-FIX & SPEC-022)', () => {
  it('conecta e muda o status para connected e physicalState para idle ao abrir o socket', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    expect(result.current.physicalState).toBe('unknown');
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    expect(result.current.twinStatus).toBe('connected');
    expect(result.current.physicalState).toBe('idle');
  });

  it('chama onSensorReport quando recebe twin:sensor_report', () => {
    const onSensorReport = vi.fn();
    const { result } = renderHook(() => useDigitalTwin({ onSensorReport }));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    act(() => MockWebSocket.instances[0].simulateMessage({ type: 'twin:sensor_report', pin: 11, value: 42 }));
    expect(onSensorReport).toHaveBeenCalledWith(11, 42);
  });

  it('atualiza physicalState quando recebe twin:physical_state', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    expect(result.current.physicalState).toBe('idle');

    act(() => MockWebSocket.instances[0].simulateMessage({ 
      type: 'twin:physical_state', 
      state: 'moving', 
      previous_state: 'idle',
      timestamp: 12345 
    }));
    expect(result.current.physicalState).toBe('moving');

    act(() => MockWebSocket.instances[0].simulateMessage({ 
      type: 'twin:physical_state', 
      state: 'idle', 
      previous_state: 'moving',
      timestamp: 12845 
    }));
    expect(result.current.physicalState).toBe('idle');
  });

  it('sendActuatorCommand envia payload correto pelo socket aberto', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    act(() => result.current.sendActuatorCommand(9, 180, 'pwm'));
    const sent = MockWebSocket.instances[0].sent.find(m => m.type === 'twin:actuator_command');
    expect(sent).toMatchObject({ pin: 9, value: 180, mode: 'pwm' });
  });

  it('sendActuatorCommand não envia nada se o socket não está aberto', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.sendActuatorCommand(9, 180, 'pwm'));
    expect(MockWebSocket.instances.length === 0 || MockWebSocket.instances[0].sent.length === 0).toBe(true);
  });

  it('desconecta automaticamente após 3s sem heartbeat (fail-safe P-7) e define physicalState para unknown', () => {
    const onLog = vi.fn();
    const { result } = renderHook(() => useDigitalTwin({ onLog }));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    expect(result.current.twinStatus).toBe('connected');
    expect(result.current.physicalState).toBe('idle');
    act(() => vi.advanceTimersByTime(3100));
    expect(result.current.twinStatus).toBe('disconnected');
    expect(result.current.physicalState).toBe('unknown');
  });
});
