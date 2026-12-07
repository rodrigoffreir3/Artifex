import React, { useState, useEffect, useCallback } from 'react';
import { Cpu, Copy, Check, Download, AlertTriangle, ShieldCheck, Terminal, X } from 'lucide-react';
import api from '../services/api';

const TARGET_META = {
  esp32: {
    label: 'MicroPython',
    filename: 'main.py',
    mime: 'text/x-python',
    terminalTitle: 'Execute no Terminal do seu Notebook:',
    downloadLabel: 'Baixar Arquivo .py',
  },
  arduino_uno: {
    label: 'C++ (.ino)',
    filename: 'artifex_uno.ino',
    mime: 'text/x-c++src',
    terminalTitle: 'Execute no Terminal do seu Notebook (arduino-cli) ou baixe o .ino:',
    downloadLabel: 'Baixar Sketch .ino',
  },
  raspberrypi: {
    label: 'CPython',
    filename: 'maker_hardware.py',
    mime: 'text/x-python',
    terminalTitle: 'Execute no Terminal do Raspberry Pi:',
    downloadLabel: 'Baixar Arquivo .py',
  },
};

export const CommissionModal = ({ isOpen, onClose, activeProjectId, code, onLog }) => {
  const [target, setTarget] = useState('esp32'); // 'esp32' | 'arduino_uno' | 'raspberrypi'
  const [loading, setLoading] = useState(false);
  const [commissionData, setCommissionData] = useState(null);
  const [error, setError] = useState(null);
  const [copiedSha, setCopiedSha] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [activeTab, setActiveTab] = useState('command'); // 'command' | 'code'

  const handleCommission = useCallback(async (selectedTarget) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post(`/commission/${activeProjectId}`, {
        target: selectedTarget,
        code: code
      });
      setCommissionData(response.data);
      if (onLog) {
        onLog(`[COMISSIONAMENTO]: Código transpilado com sucesso para ${selectedTarget.toUpperCase()}. SHA-256: ${response.data.sha256.substring(0, 12)}...`);
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || "Erro desconhecido ao comissionar";
      setError(errMsg);
      if (onLog) {
        onLog(`❌ [ERRO COMISSIONAMENTO]: ${errMsg}`);
      }
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, code, onLog]);

  useEffect(() => {
    if (isOpen) {
      if (activeProjectId) {
        handleCommission(target);
      } else {
        setCommissionData(null);
        setError("Nenhum projeto ativo selecionado. Crie ou selecione um projeto no topo para comissionar.");
      }
    } else {
      setCommissionData(null);
      setError(null);
    }
  }, [isOpen, activeProjectId, target, handleCommission]);

  const handleCopySha = () => {
    if (commissionData?.sha256) {
      navigator.clipboard.writeText(commissionData.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    }
  };

  const handleCopyCommand = () => {
    if (commissionData?.flash_command) {
      navigator.clipboard.writeText(commissionData.flash_command);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  const currentTargetMeta = TARGET_META[target] || TARGET_META.esp32;

  const handleDownloadPy = () => {
    if (commissionData?.device_code) {
      const blob = new Blob([commissionData.device_code], { type: currentTargetMeta.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = currentTargetMeta.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans select-none animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-750 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-slate-950/80 px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400">
              <Cpu size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                Comissionamento Físico de Hardware
              </h2>
              <p className="text-[10px] text-slate-400 font-mono">
                SPEC-019 • Transpilação, validação de integridade e gravação na placa
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Seletor de Alvo (Target) */}
        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold block mb-2">
              Selecione o Hardware Alvo:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setTarget('esp32')}
                className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer text-left ${
                  target === 'esp32'
                    ? 'bg-emerald-950/40 border-emerald-500/80 shadow-[0_0_15px_rgba(16,185,129,0.15)] text-emerald-300'
                    : 'bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className={`p-2 rounded-lg shrink-0 ${target === 'esp32' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
                  <Cpu size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-200 truncate">ESP32 (MicroPython)</div>
                  <div className="text-[9px] text-slate-400 font-mono">USB Serial • ADC 0-1023</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTarget('arduino_uno')}
                className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer text-left ${
                  target === 'arduino_uno'
                    ? 'bg-cyan-950/40 border-cyan-500/80 shadow-[0_0_15px_rgba(6,182,212,0.15)] text-cyan-300'
                    : 'bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className={`p-2 rounded-lg shrink-0 ${target === 'arduino_uno' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-400'}`}>
                  <Cpu size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-200 truncate">Arduino Uno (C++ .ino)</div>
                  <div className="text-[9px] text-slate-400 font-mono">USB • arduino-cli / IDE</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTarget('raspberrypi')}
                className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer text-left ${
                  target === 'raspberrypi'
                    ? 'bg-indigo-950/40 border-indigo-500/80 shadow-[0_0_15px_rgba(99,102,241,0.15)] text-indigo-300'
                    : 'bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className={`p-2 rounded-lg shrink-0 ${target === 'raspberrypi' ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-800 text-slate-400'}`}>
                  <Terminal size={20} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-200 truncate">Raspberry Pi (CPython)</div>
                  <div className="text-[9px] text-slate-400 font-mono">Via Rede • curl | bash</div>
                </div>
              </button>
            </div>
          </div>

          {/* Estado de Carregamento */}
          {loading && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs text-slate-300 font-mono">Validando AST Guard e gerando código para {target.toUpperCase()}...</p>
            </div>
          )}

          {/* Mensagem de Erro (Fail Closed) */}
          {error && !loading && (
            <div className="bg-red-950/40 border border-red-500/40 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="text-red-400 shrink-0 mt-0.5" size={18} />
              <div className="flex-1">
                <div className="text-xs font-bold text-red-300 mb-1">Comissionamento Bloqueado por Segurança</div>
                <div className="text-[11px] text-red-200/90 font-mono select-text whitespace-pre-wrap">{error}</div>
              </div>
            </div>
          )}

          {/* Resultado de Sucesso */}
          {commissionData && !loading && !error && (
            <div className="flex flex-col gap-3">
              {/* Badge SHA-256 */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-hidden">
                  <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                  <span className="text-[10px] font-mono uppercase font-bold text-slate-400 shrink-0">SHA-256:</span>
                  <span className="text-[11px] font-mono text-emerald-300 truncate select-text">
                    {commissionData.sha256}
                  </span>
                </div>
                <button
                  onClick={handleCopySha}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-md text-[10px] font-mono uppercase flex items-center gap-1 shrink-0 cursor-pointer transition-colors border border-slate-700"
                >
                  {copiedSha ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  {copiedSha ? "Copiado!" : "Copiar"}
                </button>
              </div>

              {/* Abas: Comando vs Código */}
              <div className="flex border-b border-slate-800 gap-4 text-xs font-mono">
                <button
                  onClick={() => setActiveTab('command')}
                  className={`pb-2 border-b-2 font-bold transition-all cursor-pointer ${
                    activeTab === 'command'
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ▶️ Comando de Gravação
                </button>
                <button
                  onClick={() => setActiveTab('code')}
                  className={`pb-2 border-b-2 font-bold transition-all cursor-pointer ${
                    activeTab === 'code'
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  📝 Código Transpilado ({currentTargetMeta.label})
                </button>
              </div>

              {activeTab === 'command' ? (
                <div className="bg-slate-950 rounded-xl border border-slate-800 p-4 flex flex-col gap-3">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[10px] text-slate-400 font-mono uppercase font-bold">
                      {currentTargetMeta.terminalTitle}
                    </span>
                    <button
                      onClick={handleCopyCommand}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded text-[10px] font-mono uppercase flex items-center gap-1 cursor-pointer transition-all shadow-md active:scale-95 shrink-0"
                    >
                      {copiedCmd ? <Check size={12} /> : <Copy size={12} />}
                      {copiedCmd ? "Comando Copiado!" : "Copiar Comando"}
                    </button>
                  </div>
                  
                  <pre className="bg-black/80 p-3 rounded-lg text-xs font-mono text-emerald-300 border border-slate-800 overflow-x-auto select-text whitespace-pre-wrap">
                    {commissionData.flash_command}
                  </pre>

                  <div className="text-[10px] text-slate-400 space-y-1">
                    {target === 'esp32' ? (
                      <>
                        <p>💡 <b>Como funciona:</b> O script conecta ao ESP32 via USB com <code className="text-slate-300">mpremote</code>, valida o SHA-256 e grava como <code className="text-slate-300">:main.py</code>.</p>
                        <p>🔌 Certifique-se de que o ESP32 está conectado via cabo USB.</p>
                      </>
                    ) : target === 'arduino_uno' ? (
                      <>
                        <p>💡 <b>Como funciona:</b> O Artifex transpila seu Python para C++ (<code className="text-slate-300">artifex_uno.ino</code>), valida o SHA-256 e grava via <code className="text-slate-300">arduino-cli</code> (informe <code className="text-slate-300">--port /dev/ttyACM0</code> ou <code className="text-slate-300">COM3</code>).</p>
                        <p>📦 Prefere a Arduino IDE? Abra a aba <b>Código Transpilado</b> e clique em <b>Baixar Sketch .ino</b>.</p>
                      </>
                    ) : (
                      <>
                        <p>💡 <b>Como funciona:</b> O comando baixa o script via rede, valida o SHA-256 de integridade e executa diretamente no Raspberry Pi.</p>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-950 rounded-xl border border-slate-800 p-4 flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-slate-400 font-mono uppercase font-bold">
                      Arquivo pronto para gravação ({currentTargetMeta.filename}):
                    </span>
                    <button
                      onClick={handleDownloadPy}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded text-[10px] font-mono uppercase flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                    >
                      <Download size={12} /> {currentTargetMeta.downloadLabel}
                    </button>
                  </div>
                  <pre className="bg-black/80 p-3 rounded-lg text-[11px] font-mono text-slate-300 border border-slate-800 max-h-52 overflow-y-auto select-text whitespace-pre">
                    {commissionData.device_code}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-950/80 px-5 py-3 border-t border-slate-800 flex justify-between items-center">
          <span className="text-[9px] text-slate-500 font-mono">
            Validade do token de gravação: 24 horas
          </span>
          <button
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors border border-slate-700"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default CommissionModal;
