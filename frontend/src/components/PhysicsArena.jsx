import React, { useEffect, useRef } from 'react';
import Matter from 'matter-js';
import { useMakerStore } from '../store/useMakerStore';
import { mapPwmToForce } from '../utils/physicsUtils';

const PhysicsArena = () => {
  const sceneRef = useRef(null);
  const engineRef = useRef(null);
  const renderRef = useRef(null);
  const runnerRef = useRef(null);
  const robotRef = useRef(null);
  
  // Store instantaneous forces without causing React re-renders
  const currentForcesRef = useRef({ left: 0, right: 0 });

  useEffect(() => {
    // 1. Subscribe to Zustand store changes outside of React's render cycle
    const unsubscribe = useMakerStore.subscribe((state) => {
      currentForcesRef.current = {
        left: mapPwmToForce(state.motors.left),
        right: mapPwmToForce(state.motors.right),
      };
    });

    // 2. Initialize Matter.js Engine
    const { Engine, Render, Runner, World, Bodies, Body, Composite, Events } = Matter;
    
    const engine = Engine.create();
    engine.world.gravity.y = 0; // Top-down view, so zero Y gravity
    engineRef.current = engine;

    const render = Render.create({
      element: sceneRef.current,
      engine: engine,
      options: {
        width: 400,
        height: 600,
        wireframes: false,
        background: '#0f172a', // Tailwind slate-900 to match theme
      }
    });
    renderRef.current = render;

    // 3. Create boundaries
    const walls = [
      Bodies.rectangle(200, 0, 400, 20, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(200, 600, 400, 20, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(0, 300, 20, 600, { isStatic: true, render: { fillStyle: '#334155' } }),
      Bodies.rectangle(400, 300, 20, 600, { isStatic: true, render: { fillStyle: '#334155' } })
    ];

    // 4. Create Diff-Drive Robot body
    // Represented as a chassis with two side wheels
    const chassis = Bodies.rectangle(200, 500, 40, 60, { render: { fillStyle: '#10b981' } }); // Emerald chassis
    const leftWheel = Bodies.rectangle(170, 500, 10, 30, { render: { fillStyle: '#ef4444' } }); // Red wheel
    const rightWheel = Bodies.rectangle(230, 500, 10, 30, { render: { fillStyle: '#ef4444' } }); // Red wheel

    const robot = Body.create({
      parts: [chassis, leftWheel, rightWheel],
      frictionAir: 0.1, // Simulate floor friction dampening
      mass: 5
    });
    
    robotRef.current = robot;

    World.add(engine.world, [...walls, robot]);

    // 5. Setup event listener for pre-update to inject forces continuously
    Events.on(engine, 'beforeUpdate', () => {
      const { left, right } = currentForcesRef.current;
      
      // If there's no force, physical frictionAir will naturally slow it down
      if (left === 0 && right === 0) return;

      // Applying differential drive logic as forces from wheels
      // We apply force at the offset of the wheels to generate torque and linear motion
      
      const forwardVector = {
        x: Math.sin(robot.angle),
        y: -Math.cos(robot.angle) // Negative because Y points down in canvas
      };

      // Left wheel force applied at the offset of the left wheel
      if (left > 0) {
        const leftOffset = {
          x: -15 * Math.cos(robot.angle), // Transform local offset to world position
          y: -15 * Math.sin(robot.angle)
        };
        Body.applyForce(robot, 
          { x: robot.position.x + leftOffset.x, y: robot.position.y + leftOffset.y }, 
          { x: forwardVector.x * left, y: forwardVector.y * left }
        );
      }

      // Right wheel force
      if (right > 0) {
        const rightOffset = {
          x: 15 * Math.cos(robot.angle),
          y: 15 * Math.sin(robot.angle)
        };
        Body.applyForce(robot, 
          { x: robot.position.x + rightOffset.x, y: robot.position.y + rightOffset.y }, 
          { x: forwardVector.x * right, y: forwardVector.y * right }
        );
      }
    });

    // 6. Start the physics loop and the renderer
    Render.run(render);
    const runner = Runner.create();
    Runner.run(runner, engine);
    runnerRef.current = runner;

    // Cleanup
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
  }, []);

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 border-r border-slate-800">
      <div className="flex items-center justify-between w-[400px] mb-2 px-2">
        <h3 className="text-emerald-500 font-bold uppercase text-xs tracking-widest">Arena de Física 2D</h3>
        <span className="text-[10px] text-slate-500 uppercase font-mono tracking-tighter">Matter.js Engine</span>
      </div>
      <div ref={sceneRef} className="rounded-lg overflow-hidden border-2 border-slate-700 shadow-[0_0_20px_rgba(16,185,129,0.15)] bg-slate-900" style={{ width: 400, height: 600 }}>
        {/* Canvas injected here by Matter.js */}
      </div>
    </div>
  );
};

export default PhysicsArena;
