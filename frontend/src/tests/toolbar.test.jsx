import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Toolbar } from '../components/Toolbar';

afterEach(() => {
  cleanup();
});

describe('Toolbar responsiveness and primary actions', () => {
  it('mantém Comissionar e Simular protegidos contra encolhimento/quebra na barra superior', () => {
    render(
      <Toolbar
        token="tok"
        usernameState="admin"
        myProjects={[{ id: 1, name: 'Estúdio Inicial' }]}
        isSimulating={false}
        pyodideStatus="ready"
        twinStatus="disconnected"
        physicalState="unknown"
        handleToggleTwin={vi.fn()}
        activeTab="bancada"
        openTab={vi.fn()}
        handleClear={vi.fn()}
        handleSave={vi.fn()}
        handleCommission={vi.fn()}
        handleSimulate={vi.fn()}
        handleStop={vi.fn()}
        handleLogout={vi.fn()}
      />
    );

    const commissionBtn = screen.getByRole('button', { name: /Comissionar/i });
    const simulateBtn = screen.getByRole('button', { name: /Simular/i });

    expect(commissionBtn.className).toContain('shrink-0');
    expect(commissionBtn.className).toContain('whitespace-nowrap');
    expect(simulateBtn.className).toContain('shrink-0');
    expect(simulateBtn.className).toContain('whitespace-nowrap');
  });
});
