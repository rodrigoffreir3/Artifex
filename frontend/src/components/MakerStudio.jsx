import React, { useState, useRef, useCallback, useEffect } from 'react';
import api from '../services/api';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
} from 'reactflow';
import 'reactflow/dist/style.css';
import Editor from '@monaco-editor/react';

import Sidebar from './Sidebar';
import Toolbar from './Toolbar';
import Terminal from './Terminal';
import EventSheet from './EventSheet';
import MakerNode from './MakerNode';
import TabBar from './workspace/TabBar';
import WorkspacePanel from './workspace/WorkspacePanel';
import SensorControlPanel from './SensorControlPanel';
import LDRPanel from './LDRPanel';
import DHT11Panel from './DHT11Panel';
import PIRPanel from './PIRPanel';
import PhysicsArena from './PhysicsArena';
import Arena3D from './Arena3D';
import CommissionModal from './CommissionModal';

import { useMakerStore } from '../store/useMakerStore';
import { usePyodide } from '../hooks/usePyodide';
import { useDigitalTwin } from '../hooks/useDigitalTwin';
import { transpileEventsToPython } from '../utils/eventCodegen';
import { checkElectricalFaults } from '../utils/electricalUtils';

const NODE_TYPES = { maker: MakerNode };

const TAB_CATALOG = {
  bancada:  { label: 'Bancada',          icon: 'LayoutGrid', closable: false },
  events:   { label: 'Folha de Eventos', icon: 'Zap',        closable: true },
  code:     { label: 'Editor Monaco',    icon: 'Code2',      closable: true },
  arena2d:  { label: 'Arena 2D',         icon: 'Activity',   closable: true },
  arena3d:  { label: 'Arena 3D',         icon: 'Box',        closable: true },
};

export const MakerStudio = ({ token, username, onLogout }) => {
  const reactFlowWrapper = useRef(null);
  const socketRef = useRef(null);
  const logEndRef = useRef(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);

  const defaultCode = `# Artifex Studio
import RPi.GPIO as GPIO
import time

PINO_MOTOR_ESQ = 9
PINO_MOTOR_DIR = 10

print("Robô Online (PWM 0-255)...")
while True:
    time.sleep(0.1)`;

  const [code, setCode] = useState(defaultCode);
  const [logs, setLogs] = useState(["[SISTEMA]: Inicializando Ambiente Artifex..."]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isCommissionModalOpen, setIsCommissionModalOpen] = useState(false);
  const [selectedSensorNode, setSelectedSensorNode] = useState(null);

  const [myProjects, setMyProjects] = useState([]);
  const activeProjectId = useMakerStore(s => s.activeProjectId);
  const setActiveProjectId = useMakerStore(s => s.setActiveProjectId);
  
  const [events, setEvents] = useState([
    {
      id: "evt_1",
      conditions: [
        { id: "c1", type: "analog", pin: 11, op: "<", value: 50.0 }
      ],
      actions: [
        { id: "a1", type: "analog-write", pin: 9, value: 0 },
        { id: "a2", type: "analog-write", pin: 10, value: 0 },
        { id: "a3", type: "digital-write", pin: 13, value: 1 },
        { id: "a4", type: "print", value: '"⚠️ Obstaculo detectado! Motores parados | LED Ligado"' }
      ]
    },
    {
      id: "evt_2",
      conditions: [
        { id: "c2", type: "analog", pin: 11, op: ">=", value: 50.0 }
      ],
      actions: [
        { id: "a5", type: "analog-write", pin: 9, value: 180 },
        { id: "a6", type: "analog-write", pin: 10, value: 180 },
        { id: "a7", type: "digital-write", pin: 13, value: 0 },
        { id: "a8", type: "print", value: '"🚀 Pista livre! Motores em 180 PWM | LED Desligado"' }
      ]
    }
  ]);

  // Tabbed workspace states com todas as 5 abas abertas por padrão
  const [openTabs, setOpenTabs] = useState([
    { id: 'bancada', label: 'Bancada', icon: 'LayoutGrid', closable: false },
    { id: 'events', label: 'Folha de Eventos', icon: 'Zap', closable: true },
    { id: 'code', label: 'Editor Monaco', icon: 'Code2', closable: true },
    { id: 'arena2d', label: 'Arena 2D', icon: 'Activity', closable: true },
    { id: 'arena3d', label: 'Arena 3D', icon: 'Box', closable: true },
  ]);
  const [activeTab, setActiveTab] = useState('bancada');

  const openTab = useCallback((id) => {
    setOpenTabs(tabs => tabs.some(t => t.id === id) ? tabs : [...tabs, { id, ...TAB_CATALOG[id] }]);
    setActiveTab(id);
  }, []);

  const closeTab = useCallback((id) => {
    setOpenTabs(tabs => tabs.filter(t => t.id !== id));
    setActiveTab(curr => curr === id ? 'bancada' : curr);
  }, []);

  const [isCodeLinked, setIsCodeLinked] = useState(true);

  // Transpilador automático Reativo em tempo real
  useEffect(() => {
    if (isCodeLinked) {
      const py = transpileEventsToPython(events);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCode(py);
    }
  }, [events, isCodeLinked]);

  const lastClickRef = useRef(0);
  const pin14StateRef = useRef(0);

  const sendAnalogSignal = useMakerStore(s => s.sendAnalogSignal);
  const sendDigitalSignal = useMakerStore(s => s.sendDigitalSignal);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const pinStateRef = useRef({});
  const digitalTwinRef = useRef(null);

  const handlePyodideResult = useCallback(({ output, actions, isRealtime }) => {
    if (output && output.length > 0) {
      setLogs(prev => [...prev, ...output.map(line => `[HW]: ${line}`)]);
    }

    if (actions && actions.length > 0) {
      actions.forEach(action => {
        const { type, pin, value } = action;

        // Disparo para o atuador físico real via Digital Twin (SPEC-018-FIX Item 1)
        if (digitalTwinRef.current && digitalTwinRef.current.twinStatus === 'connected') {
          const mode = type === 'D' ? 'digital' : 'pwm';
          digitalTwinRef.current.sendActuatorCommand(pin, value, mode);
        }

        if (type === 'D') {
          const isHigh = value === 1;
          if (pin === 9) useMakerStore.getState().updateMotorState('left', isHigh ? 255 : 0);
          if (pin === 10) useMakerStore.getState().updateMotorState('right', isHigh ? 255 : 0);

          setNodes((nds) => nds.map((node) => {
            const label = node.data.label ? node.data.label.toUpperCase() : '';
            if (label.includes("LED") || (pin === 15 && label.includes("SERVO"))) {
              return { ...node, data: { ...node.data, isHigh } };
            }
            return node;
          }));
        } else if (type === 'A' || type === 'PWM') {
          const pwmValue = value;
          if (pin === 9) useMakerStore.getState().updateMotorState('left', pwmValue);
          if (pin === 10) useMakerStore.getState().updateMotorState('right', pwmValue);

          setNodes((nds) => nds.map((node) => {
            const label = node.data.label ? node.data.label.toUpperCase() : '';
            if (label.includes("LED")) {
              return { ...node, data: { ...node.data, pwmValue, isHigh: pwmValue > 0 } };
            }
            return node;
          }));
        }
      });
    }

    if (!isRealtime) {
      setIsSimulating(false);
      setLogs(prev => [...prev, "[SISTEMA]: Simulação finalizada."]);
    }
  }, [setNodes]);

  const handlePyodideError = useCallback((message) => {
    setLogs(prev => [...prev, `🔴 ERRO: ${message}`]);
    setIsSimulating(false);
  }, []);

  const pyodide = usePyodide(handlePyodideResult, handlePyodideError);

  useEffect(() => {
    if (pyodide.status === 'loading') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLogs(prev => [...prev, "[SISTEMA]: ⟳ Carregando ambiente Python (Pyodide WASM)... (primeira vez pode levar alguns segundos)"]);
    } else if (pyodide.status === 'ready') {
      setLogs(prev => [...prev, "[SISTEMA]: ✅ Ambiente Python (Pyodide WASM) pronto!"]);
    }
  }, [pyodide.status]);

  const localSendAnalogSignal = useCallback((pin, value) => {
    pinStateRef.current[pin] = value;
    pyodide.injectSignal(pin, value);
    sendAnalogSignal(pin, value);
  }, [pyodide, sendAnalogSignal]);

  const localSendDigitalSignal = useCallback((pin, value) => {
    pinStateRef.current[pin] = value;
    pyodide.injectSignal(pin, value);
    sendDigitalSignal(pin, value);
  }, [pyodide, sendDigitalSignal]);

  // Digital Twin Bidirecional (SPEC-018)
  const handleDigitalTwinSensorReport = useCallback((pin, value) => {
    localSendAnalogSignal(pin, value);
  }, [localSendAnalogSignal]);

  const digitalTwin = useDigitalTwin({
    onSensorReport: handleDigitalTwinSensorReport,
    onLog: (msg) => setLogs(prev => [...prev, msg])
  });

  useEffect(() => {
    digitalTwinRef.current = digitalTwin;
  }, [digitalTwin]);

  // Carrega a lista de projetos do usuário autenticado (SPEC-006)
  useEffect(() => {
    if (!token) return;

    api.get('/projects/mine')
      .then(response => {
        setMyProjects(response.data);
        if (response.data.length > 0) {
          const currentActive = useMakerStore.getState().activeProjectId;
          if (!currentActive) {
            setActiveProjectId(response.data[0].id);
          }
        }
      })
      .catch(error => {
        console.error("Erro ao carregar lista de projetos:", error);
      });
  }, [token, setActiveProjectId]);

  // Carrega o projeto ativo selecionado (SPEC-006)
  useEffect(() => {
    if (!token || !activeProjectId) return;

    api.get(`/project/${activeProjectId}`)
      .then(response => {
        const data = response.data;
        if (data.circuit_data?.nodes) {
          const cleanedNodes = data.circuit_data.nodes.map(n => ({
            ...n,
            type: 'maker',
            style: {}
          }));
          setNodes(cleanedNodes);
          setEdges(data.circuit_data.edges || []);
        } else {
          setNodes([]);
          setEdges([]);
        }
        if (data.code_content) setCode(data.code_content);
        setLogs(prev => [...prev, `[SISTEMA]: Projeto ID ${activeProjectId} carregado com sucesso.`]);
      })
      .catch(error => { 
        console.error("Erro ao carregar projeto ativo:", error); 
        setLogs(prev => [...prev, `[ERRO]: Falha ao carregar o projeto: ${error.response?.data?.message || error.message}`]);
      });
  }, [token, activeProjectId, setNodes, setEdges]);

  const onConnect = useCallback(
    (params) => {
      let wireColor = '#10b981';
      if (params.sourceHandle === '5V' || params.sourceHandle === '3.3V') {
        wireColor = '#ef4444';
      } else if (params.sourceHandle?.startsWith('GND')) {
        wireColor = '#0f172a';
      }

      setEdges((eds) => addEdge({ 
        ...params, 
        type: 'smoothstep',
        animated: true, 
        style: { stroke: wireColor, strokeWidth: 3 } 
      }, eds));
    },
    [setEdges]
  );

  // Monitora conexões elétricas e valida curtos/sobretensões em tempo real
  useEffect(() => {
    checkElectricalFaults(nodes, edges, setNodes, setLogs, isSimulating, setIsSimulating, socketRef, activeProjectId);
  }, [nodes, edges, isSimulating, activeProjectId, setNodes]);

  const onDrop = useCallback((event) => {
    event.preventDefault();
    const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
    const rawData = event.dataTransfer.getData('application/reactflow');
    if (!rawData) return;

    const { nodeType, label, icon, imageUrl, footprint } = JSON.parse(rawData);
    const position = reactFlowInstance.screenToFlowPosition({
      x: event.clientX - reactFlowBounds.left,
      y: event.clientY - reactFlowBounds.top,
    });

    const newNode = {
      id: `comp_${Date.now()}`,
      type: nodeType,
      position,
      data: { label, icon, imageUrl, isHigh: false, pwmValue: 0, footprint },
      style: {}
    };
    setNodes((nds) => nds.concat(newNode));
  }, [reactFlowInstance, setNodes]);

  const handleSave = async () => {
    if (!activeProjectId) return;
    try {
      await api.post('/save', { project_id: activeProjectId, nodes, edges, code });
      setLogs(prev => [...prev, "[SISTEMA]: 💾 Projeto salvo no SQLite com sucesso!"]);
    } catch {
      setLogs(prev => [...prev, "[ERRO]: Falha ao salvar o projeto."]);
    }
  };

  const handleClear = () => {
    if (window.confirm("Limpar a bancada? Isso removerá as peças não salvas da tela.")) {
      setNodes([]);
      setEdges([]);
      setCode(defaultCode);
      setLogs(["[SISTEMA]: Bancada limpa. Pronto para um novo circuito."]);
    }
  };

  const handleSimulate = async () => {
    if (isSimulating) return;
    if (!activeProjectId) return;
    if (nodes.length === 0) {
      setLogs(prev => [...prev, "[AVISO]: A bancada está vazia. Adicione componentes antes de simular."]);
      return;
    }

    const hasPowerFaults = edges.some(edge => 
      (edge.sourceHandle === "5V" || edge.sourceHandle === "3.3V") && 
      (edge.targetHandle === "GND1" || edge.targetHandle === "GND2") && 
      edge.source === edge.target
    );
    const hasBurnedComponents = nodes.some(node => node.data?.burned === true);

    if (hasPowerFaults) {
      setLogs(prev => [...prev, "❌ [BLOQUEIO DE SEGURANÇA]: Não é possível simular. Há um CURTO-CIRCUITO ativo na bancada! Remova a fiação direta entre VCC e GND."]);
      return;
    }
    if (hasBurnedComponents) {
      setLogs(prev => [...prev, "❌ [BLOQUEIO DE SEGURANÇA]: Não é possível simular. Existem componentes danificados/queimados na bancada! Remova as peças avariadas e substitua por novas."]);
      return;
    }

    pin14StateRef.current = 0;

    // Garante valores iniciais realistas para sensores
    if (pinStateRef.current[11] === undefined) pinStateRef.current[11] = 60.0;
    if (pinStateRef.current[12] === undefined) pinStateRef.current[12] = 500.0;
    if (pinStateRef.current[13] === undefined) pinStateRef.current[13] = 25.0;
    if (pinStateRef.current[14] === undefined) pinStateRef.current[14] = 0;

    let codeToRun = code;
    // Se o código do Monaco estiver vazio ou se o usuário estiver na aba da Folha de Eventos
    if (!codeToRun.trim() || activeTab === 'events') {
      codeToRun = transpileEventsToPython(events);
      setCode(codeToRun);
      setIsCodeLinked(true);
      setLogs(prev => [...prev, "[SISTEMA]: Código Python compilado automaticamente a partir da Folha de Eventos."]);
    }

    setIsSimulating(true);
    setLogs(prev => [...prev, "-----------------------------------", "[SISTEMA]: Iniciando simulação no browser (Pyodide WASM)..."]);
    
    pyodide.run(codeToRun, pinStateRef.current);
  };

  const handleStop = () => {
    pyodide.stop();
    // Parar a simulação desliga os motores: sem isto o robô seguia empurrado pelo último PWM
    useMakerStore.getState().updateMotorState('left', 0);
    useMakerStore.getState().updateMotorState('right', 0);
    setIsSimulating(false);
    setLogs(prev => [...prev, "[SISTEMA]: Simulação interrompida pelo usuário."]);
  };

  const onNodeClick = useCallback((event, node) => {
    const label = node.data.label ? node.data.label.toUpperCase() : '';
    if (label.includes("SENSOR") || label.includes("HC-SR04") || label.includes("LDR") || label.includes("DHT11") || label.includes("PIR")) {
      setSelectedSensorNode(node);
    } else if (isSimulating && activeProjectId) {
      const now = Date.now();
      if (now - lastClickRef.current < 100) return;
      lastClickRef.current = now;

      pin14StateRef.current = pin14StateRef.current === 0 ? 1 : 0;
      localSendDigitalSignal(14, pin14StateRef.current);
    }
  }, [isSimulating, activeProjectId, localSendDigitalSignal]);

  const onPaneClick = useCallback(() => { 
    setSelectedSensorNode(null);
  }, []);

  return (
    <div className="flex flex-col h-screen bg-slate-950 font-sans select-none text-slate-200">
      <Toolbar 
        token={token}
        usernameState={username}
        myProjects={myProjects}
        isSimulating={isSimulating}
        pyodideStatus={pyodide.status}
        twinStatus={digitalTwin.twinStatus}
        physicalState={digitalTwin.physicalState}
        handleToggleTwin={() => digitalTwin.twinStatus === 'connected' ? digitalTwin.disconnect() : digitalTwin.connect()}
        activeTab={activeTab}
        openTab={openTab}
        handleClear={handleClear}
        handleSave={handleSave}
        handleCommission={() => setIsCommissionModalOpen(true)}
        handleSimulate={handleSimulate}
        handleStop={handleStop}
        handleLogout={onLogout}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar />

        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Barra de Abas */}
          <TabBar 
            openTabs={openTabs}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onCloseTab={closeTab}
            onAddTab={openTab}
          />

          {/* Workspace Area */}
          <div className="flex-1 relative overflow-hidden">
            <WorkspacePanel 
              openTabs={openTabs}
              activeTab={activeTab}
              bancadaContent={
                <div className="w-full h-full relative" ref={reactFlowWrapper}>
                  <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    onConnect={onConnect}
                    onInit={setReactFlowInstance}
                    onDrop={onDrop}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                    nodeTypes={NODE_TYPES}
                    onNodeClick={onNodeClick}
                    onPaneClick={onPaneClick}
                    snapToGrid={true}
                    snapGrid={[15, 15]}
                    fitView
                  >
                    <Background color="#475569" gap={20} size={2} variant="dots" className="bg-[#0f172a]" />
                    <Controls className="bg-slate-800 border-slate-700 fill-emerald-500" />
                    <MiniMap nodeColor="#10b981" maskColor="rgba(15, 23, 42, 0.8)" className="bg-slate-800 border border-slate-700 rounded-lg" />
                  </ReactFlow>

                  {selectedSensorNode && (() => {
                    const label = selectedSensorNode.data.label ? selectedSensorNode.data.label.toUpperCase() : '';
                    if (label.includes("LDR")) {
                      return (
                        <LDRPanel 
                          node={selectedSensorNode}
                          onClose={() => setSelectedSensorNode(null)}
                          onSliderChange={(val) => localSendAnalogSignal(selectedSensorNode.data.pin || 12, val)}
                        />
                      );
                    }
                    if (label.includes("DHT11")) {
                      return (
                        <DHT11Panel 
                          node={selectedSensorNode}
                          onClose={() => setSelectedSensorNode(null)}
                          onSliderChange={(val) => localSendAnalogSignal(selectedSensorNode.data.pin || 13, val)}
                        />
                      );
                    }
                    if (label.includes("PIR")) {
                      return (
                        <PIRPanel 
                          node={selectedSensorNode}
                          onClose={() => setSelectedSensorNode(null)}
                          onToggleChange={(val) => localSendDigitalSignal(selectedSensorNode.data.pin || 14, val)}
                        />
                      );
                    }
                    return (
                      <SensorControlPanel 
                        node={selectedSensorNode}
                        onClose={() => setSelectedSensorNode(null)}
                        onSliderChange={(val) => localSendAnalogSignal(selectedSensorNode.data.pin || 11, val)}
                      />
                    );
                  })()}
                </div>
              }
              arena2dContent={
                <div className="w-full h-full z-10 bg-slate-950">
                  <PhysicsArena 
                    nodes={nodes} 
                    onSensorDistanceChange={(val) => localSendAnalogSignal(11, val)}
                  />
                </div>
              }
              arena3dContent={
                <Arena3D nodes={nodes} />
              }
              eventsContent={
                <div className="w-full h-full flex flex-col relative">
                  {!isCodeLinked && (
                    <div className="bg-amber-950/40 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200 font-sans flex justify-between items-center shrink-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-amber-400">⚠️ Vínculo com Editor Monaco desfeito:</span>
                        <span className="text-[11px] text-amber-300/90">Alterações aqui não estão sobrescrevendo o Monaco no momento.</span>
                      </div>
                      <button 
                        onClick={() => {
                          setIsCodeLinked(true);
                          const py = transpileEventsToPython(events);
                          setCode(py);
                          setLogs(prev => [...prev, "[SISTEMA]: Vínculo com a Folha de Eventos restabelecido! Código Python sincronizado com sucesso."]);
                        }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1 rounded text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all shadow-md active:scale-95"
                      >
                        🔗 Reativar Vínculo e Sincronizar
                      </button>
                    </div>
                  )}
                  <EventSheet 
                    events={events} 
                    setEvents={(updater) => {
                      setEvents(prev => {
                        const newEvts = typeof updater === 'function' ? updater(prev) : updater;
                        if (!code.trim() && !isCodeLinked) {
                          setIsCodeLinked(true);
                          setCode(transpileEventsToPython(newEvts));
                        }
                        return newEvts;
                      });
                    }} 
                  />
                </div>
              }
              codeContent={
                <div className="w-full h-full flex flex-col relative select-text">
                  {isCodeLinked && activeTab === 'code' && (
                    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider flex justify-between items-center shrink-0">
                      <span>🔗 Vínculo com a Folha de Eventos ativo. Qualquer edição manual pausará o vínculo.</span>
                      <button 
                        onClick={() => {
                          setIsCodeLinked(false);
                          setLogs(prev => [...prev, "[SISTEMA]: Vínculo com a Folha de Eventos desfeito manualmente."]);
                        }}
                        className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 px-2 py-0.5 rounded text-[8px] uppercase tracking-widest border border-amber-500/30 font-sans cursor-pointer"
                      >
                        Pausar Vínculo
                      </button>
                    </div>
                  )}
                  {!isCodeLinked && activeTab === 'code' && (
                    <div className="bg-slate-900 border-b border-slate-800 px-4 py-1.5 text-[10px] text-slate-300 font-mono flex justify-between items-center shrink-0">
                      <span>✂️ Edição manual do código ativa (Vínculo com a Folha de Eventos pausado).</span>
                      <button 
                        onClick={() => {
                          setIsCodeLinked(true);
                          const py = transpileEventsToPython(events);
                          setCode(py);
                          setLogs(prev => [...prev, "[SISTEMA]: Vínculo com a Folha de Eventos restabelecido. Código gerado dos eventos inserido no editor."]);
                        }}
                        className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded text-[9px] uppercase tracking-widest font-sans cursor-pointer font-bold transition-colors"
                      >
                        🔗 Reconectar à Folha de Eventos
                      </button>
                    </div>
                  )}
                  <Editor 
                    height="100%" 
                    defaultLanguage="python" 
                    theme="vs-dark" 
                    value={code} 
                    onChange={(newVal) => {
                      setCode(newVal || '');
                      if (isCodeLinked) {
                        setIsCodeLinked(false);
                        setLogs(prev => [...prev, "[AVISO]: Edição manual do código. O vínculo com a Folha de Eventos foi desfeito."]);
                      }
                    }} 
                    options={{ 
                      readOnly: activeTab === 'events',
                      minimap: { enabled: false }, 
                      fontSize: 14, 
                      fontFamily: "Fira Code, monospace",
                      contextmenu: true,
                      copyWithSyntaxHighlighting: true,
                      selectOnLineNumbers: true,
                      automaticLayout: true,
                    }} 
                  />
                </div>
              }
            />
          </div>

          {/* Terminal de output (fixo na base) */}
          <Terminal 
            logs={logs}
            isSimulating={isSimulating}
            logEndRef={logEndRef}
          />
        </div>
      </div>

      {/* Modal de Comissionamento Físico (SPEC-019) */}
      <CommissionModal 
        isOpen={isCommissionModalOpen}
        onClose={() => setIsCommissionModalOpen(false)}
        activeProjectId={activeProjectId}
        code={activeTab === 'events' || !code.trim() ? transpileEventsToPython(events) : code}
        onLog={(msg) => setLogs(prev => [...prev, msg])}
      />
    </div>
  );
};
export default MakerStudio;
