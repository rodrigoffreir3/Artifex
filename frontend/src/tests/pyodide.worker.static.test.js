import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('pyodide.worker.js — compatibilidade com module worker', () => {
  it('não deve usar importScripts (incompatível com type: module)', () => {
    const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
    const source = fs.readFileSync(workerPath, 'utf-8');
    expect(source).not.toContain('importScripts(');
  });

  it('deve carregar o pyodide via import() dinâmico do build .mjs', () => {
    const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
    const source = fs.readFileSync(workerPath, 'utf-8');
    expect(source).toMatch(/import\(["'].*pyodide\.mjs["']\)/);
  });

  it('não deve conter uma segunda implementação do AST guard embutida', () => {
    const workerPath = path.resolve(__dirname, '../workers/pyodide.worker.js');
    const source = fs.readFileSync(workerPath, 'utf-8');
    expect(source).not.toMatch(/class SecurityValidator/);
    expect(source).toMatch(/fetch\(['"]\/ast_guard\.py['"]\)/);
  });
});
