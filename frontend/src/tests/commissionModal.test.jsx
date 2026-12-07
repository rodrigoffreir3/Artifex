import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { CommissionModal } from '../components/CommissionModal';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    post: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CommissionModal component (SPEC-019)', () => {
  it('renderiza os três alvos (ESP32, Arduino Uno e Raspberry Pi) e comissiona Arduino Uno', async () => {
    api.post.mockResolvedValue({
      data: {
        status: 'success',
        uuid: 'uuid-uno-123',
        sha256: 'a'.repeat(64),
        target: 'arduino_uno',
        device_code: '#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n',
        flash_command: 'python scripts/flash_arduino.py --uuid uuid-uno-123 --sha256 aaa --url http://localhost:5001',
      },
    });

    render(
      <CommissionModal
        isOpen={true}
        onClose={vi.fn()}
        activeProjectId={1}
        code="digitalWrite(13, 1)"
        onLog={vi.fn()}
      />
    );

    expect(screen.getByText(/ESP32 \(MicroPython\)/i)).toBeTruthy();
    const unoButton = screen.getByText(/Arduino Uno \(C\+\+ \.ino\)/i);
    expect(unoButton).toBeTruthy();
    expect(screen.getByText(/Raspberry Pi \(CPython\)/i)).toBeTruthy();

    fireEvent.click(unoButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/commission/1', {
        target: 'arduino_uno',
        code: 'digitalWrite(13, 1)',
      });
    });

    expect(await screen.findByText(/scripts\/flash_arduino\.py/i)).toBeTruthy();
  });
});
