import React, { useCallback, useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import { RotateCcw } from 'lucide-react';
import { useMakerStore } from '../store/useMakerStore';
import { INITIAL_ROBOT_POSE, motorsToForces, resetRobotBody } from '../utils/physicsUtils';

// Algoritmo matemático para intersecção de dois segmentos de reta (Raycasting preciso)
function lineIntersection(p1, p2, p3, p4) {
  const denominator = (p4.y - p3.y) * (p2.x - p1.x) - (p4.x - p3.x) * (p2.y - p1.y);
  if (denominator === 0) return null; // Paralelos

  const ua = ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) / denominator;
  const ub = ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) / denominator;

  // Verifica se a intersecção está dentro de ambos os segmentos
  if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
    return {
      x: p1.x + ua * (p2.x - p1.x),
      y: p1.y + ua * (p2.y - p1.y)
    };
  }
  return null;
}

const PhysicsArena = ({ nodes = [], onSensorDistanceChange }) => {
  const sceneRef = useRef(null);
  const engineRef = useRef(null);
  const renderRef = useRef(null);
  const runnerRef = useRef(null);
  const robotRef = useRef(null);
  const initialPoseRef = useRef(INITIAL_ROBOT_POSE);
  
  const [sensorDistance, setSensorDistance] = useState(300.0);
  
  // Armazena forças instantâneas sem causar re-renderizações cíclicas
  const currentForcesRef = useRef({ left: 0, right: 0 });

  // Refs de rede para controlar a telemetria WebSocket (Prevenção de sobrecarga no Go/Python)
  const lastSentTimeRef = useRef(0);
  const lastSentValueRef = useRef(0);
  const onSensorDistanceChangeRef = useRef(onSensorDistanceChange);

  useEffect(() => {
    onSensorDistanceChangeRef.current = onSensorDistanceChange;
  }, [onSensorDistanceChange]);

  // Determina se o sensor HC-SR04 está de fato montado na bancada e íntegro (SPEC-004)
  const isSensorActive = nodes.some(node => {
    const label = node.data?.label ? node.data.label.toUpperCase() : '';
    return (label.includes("SENSOR") || label.includes("HC-SR04")) && !node.data?.burned;
  });

  useEffect(() => {
    // 1. Parte do estado atual dos motores (o PWM pode ter sido ligado antes de esta aba abrir)
    //    e acompanha as alterações seguintes no Zustand
    currentForcesRef.current = motorsToForces(useMakerStore.getState().motors);
    const unsubscribe = useMakerStore.subscribe((state) => {
      currentForcesRef.current = motorsToForces(state.motors);
    });

    // 2. Inicialização da Engine de Física
    const { Engine, Render, Runner, World, Bodies, Body, Events } = Matter;
    
    const engine = Engine.create();
    engine.world.gravity.y = 0; // Visão de cima (top-down), gravidade zero
    engineRef.current = engine;

    const render = Render.create({
      element: sceneRef.current,
      engine: engine,
      options: {
        width: 400,
        height: 600,
        wireframes: false,
        background: '#0f172a', // Tailwind slate-900
      }
    });
    renderRef.current = render;

    // 3. Criação de Limites da Arena (Paredes)
    const walls = [
      Bodies.rectangle(200, 0, 400, 20, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(200, 600, 400, 20, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(0, 300, 20, 600, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(400, 300, 20, 600, { isStatic: true, render: { fillStyle: '#334155' } })
    ];

    // 4. Criação de Obstáculos Físicos na Arena (Fase Tática II)
    const obstacles = [
      Bodies.circle(100, 250, 35, { isStatic: true, render: { fillStyle: '#475569' } }),
      Bodies.rectangle(300, 180, 70, 70, { isStatic: true, render: { fillStyle: '#475569' } }),
      Bodies.circle(230, 400, 30, { isStatic: true, render: { fillStyle: '#475569' } })
    ];

    // 5. Criação do Corpo Físico do Robô (Tração Diferencial)
    const chassis = Bodies.rectangle(200, 500, 45, 65, { render: { fillStyle: '#10b981' } }); // Chassi Esmeralda
    const leftWheel = Bodies.rectangle(168, 500, 10, 30, { render: { fillStyle: '#ef4444' } }); // Roda Vermelha
    const rightWheel = Bodies.rectangle(232, 500, 10, 30, { render: { fillStyle: '#ef4444' } }); // Roda Vermelha

    const robot = Body.create({
      parts: [chassis, leftWheel, rightWheel],
      frictionAir: 0.12, // Atrito do piso simulado
      mass: 5
    });
    robotRef.current = robot;
    initialPoseRef.current = { x: robot.position.x, y: robot.position.y, angle: 0 };

    World.add(engine.world, [...walls, ...obstacles, robot]);

    // Variáveis locais para rastrear a posição do sensor de raycasting
    let rayStart = { x: 200, y: 500 };
    let rayEnd = { x: 200, y: 200 };
    let headingVec = { x: 0, y: -1 };
    let distanceValue = 300.0;

    // 6. Loop de Pré-Atualização Física (beforeUpdate)
    Events.on(engine, 'beforeUpdate', () => {
      const { left, right } = currentForcesRef.current;
      
      // Vetor de direção de movimento baseado na rotação atual do robô
      headingVec = {
        x: Math.sin(robot.angle),
        y: -Math.cos(robot.angle) // Negativo porque o Y do Canvas cresce para baixo
      };

      // Injeta forças de movimento diferencial (Fase 3)
      if (left !== 0 || right !== 0) {
        if (left > 0) {
          const leftOffset = {
            x: -18 * Math.cos(robot.angle),
            y: -18 * Math.sin(robot.angle)
          };
          Body.applyForce(robot, 
            { x: robot.position.x + leftOffset.x, y: robot.position.y + leftOffset.y }, 
            { x: headingVec.x * left, y: headingVec.y * left }
          );
        }

        if (right > 0) {
          const rightOffset = {
            x: 18 * Math.cos(robot.angle),
            y: 18 * Math.sin(robot.angle)
          };
          Body.applyForce(robot, 
            { x: robot.position.x + rightOffset.x, y: robot.position.y + rightOffset.y }, 
            { x: headingVec.x * right, y: headingVec.y * right }
          );
        }
      }

      // --- CÁLCULO DO RAYCASTING ULTRASSÔNICO (Fase Tática II) ---
      // Origem do raio (frente do chassi)
      rayStart = {
        x: robot.position.x + headingVec.x * 32,
        y: robot.position.y + headingVec.y * 32
      };

      // Fim do raio (alcance do sensor: 300 pixels = 300 cm)
      const maxRange = 300;
      rayEnd = {
        x: rayStart.x + headingVec.x * maxRange,
        y: rayStart.y + headingVec.y * maxRange
      };

      // Filtra apenas corpos que não pertençam ao próprio robô
      const allObstacles = [...walls, ...obstacles];
      let minDistance = maxRange;

      // Executa o raycast analítico verificando as intersecções de arestas
      for (const obs of allObstacles) {
        const vertices = obs.vertices;
        for (let i = 0; i < vertices.length; i++) {
          const v1 = vertices[i];
          const v2 = vertices[(i + 1) % vertices.length];
          const intersection = lineIntersection(rayStart, rayEnd, v1, v2);
          if (intersection) {
            const dist = Math.hypot(intersection.x - rayStart.x, intersection.y - rayStart.y);
            if (dist < minDistance) {
              minDistance = dist;
            }
          }
        }
      }

      distanceValue = minDistance;

      // --- TRANSMISSÃO DE SINAIS DO LOOP FECHADO (React -> Go -> Python) ---
      // SÓ emite sinal de telemetria se o sensor estiver ativamente conectado na bancada (SPEC-004)
      const now = Date.now();
      if (now - lastSentTimeRef.current > 100) { // Limitado a 10Hz para leveza total
        const diff = Math.abs(distanceValue - lastSentValueRef.current);
        if (diff > 0.4) {
          if (isSensorActive) {
            const cleanVal = parseFloat(distanceValue.toFixed(1));
            if (onSensorDistanceChangeRef.current) {
              onSensorDistanceChangeRef.current(cleanVal);
            }
            useMakerStore.getState().sendAnalogSignal(11, cleanVal);
          }
          lastSentTimeRef.current = now;
          lastSentValueRef.current = distanceValue;
          setSensorDistance(distanceValue);
        }
      }
    });

    // 7. Customização do Canvas do Matter.js para desenhar o feixe do sensor
    Events.on(render, 'afterRender', () => {
      const context = render.context;
      if (!context) return;

      // Desenha o feixe tracejado translúcido do Raycast
      context.beginPath();
      context.moveTo(rayStart.x, rayStart.y);
      context.lineTo(rayEnd.x, rayEnd.y);
      context.strokeStyle = isSensorActive ? 'rgba(239, 68, 68, 0.45)' : 'rgba(100, 116, 139, 0.2)'; // Vermelho se ativo, Cinza claro se inativo
      context.lineWidth = 1.5;
      context.setLineDash([4, 4]); // Efeito tracejado
      context.stroke();
      context.setLineDash([]); // Reseta estilo

      // Desenha o ponto sólido vermelho onde há colisão
      if (distanceValue < 300 && isSensorActive) {
        const hitX = rayStart.x + headingVec.x * distanceValue;
        const hitY = rayStart.y + headingVec.y * distanceValue;
        context.beginPath();
        context.arc(hitX, hitY, 5, 0, 2 * Math.PI);
        context.fillStyle = '#ef4444'; // Círculo Vermelho de colisão
        context.fill();
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1;
        context.stroke();
      }
    });

    // Executa e inicia a simulação física
    Render.run(render);
    const runner = Runner.create();
    Runner.run(runner, engine);
    runnerRef.current = runner;

    return () => {
      unsubscribe();
      Render.stop(render);
      Runner.stop(runner);
      if (engineRef.current) World.clear(engineRef.current.world, false);
      if (engineRef.current) Engine.clear(engineRef.current);
      if (render.canvas) render.canvas.remove();
      render.canvas = null;
      render.context = null;
      render.textures = {};
    };
  // Só recria a física quando o sensor aparece ou some. Depender de `nodes` recriava a arena a cada piscada de LED
  // durante a simulação e devolvia o robô ao ponto de partida, então ele nunca saía do lugar.
  }, [isSensorActive]);

  const handleResetRobot = useCallback(() => {
    const resetDone = resetRobotBody(Matter.Body, robotRef.current, initialPoseRef.current);
    if (!resetDone) return;
    // Força reemissão imediata da leitura do sonar na nova posição inicial
    lastSentTimeRef.current = 0;
    lastSentValueRef.current = -1;
  }, []);

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 border-r border-slate-800 relative">
      <div className="flex items-center justify-between w-[400px] mb-2 px-2">
        <h3 className="text-emerald-500 font-bold uppercase text-xs tracking-widest">Arena de Física 2D</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetRobot}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-emerald-500/40 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer active:scale-95"
            title="Reposicionar o robô no ponto inicial da Arena 2D"
          >
            <RotateCcw size={11} className="text-emerald-400" /> Reiniciar Robô
          </button>
          <span className="text-[10px] text-slate-500 uppercase font-mono tracking-tighter">Matter.js</span>
        </div>
      </div>
      <div ref={sceneRef} className="rounded-lg overflow-hidden border-2 border-slate-700 shadow-[0_0_20px_rgba(16,185,129,0.15)] bg-slate-900 relative" style={{ width: 400, height: 600 }}>
        {/* Painel do Sensor de Distância integrado na tela da Arena */}
        <div className={`absolute top-4 left-4 text-[9px] font-mono bg-slate-950/85 px-2.5 py-1 rounded border z-10 shadow-lg select-none ${isSensorActive ? 'text-emerald-400 border-emerald-500/20' : 'text-slate-400 border-slate-700'}`}>
          {isSensorActive ? (
            <>SENSOR ULTRASSÔNICO (Pino 11): <span className="font-bold">{sensorDistance.toFixed(1)} cm</span></>
          ) : (
            <span className="text-red-400">⚠️ SENSOR DESCONECTADO OU DANIFICADO</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default PhysicsArena;
