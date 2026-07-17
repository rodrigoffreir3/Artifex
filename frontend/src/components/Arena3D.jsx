import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { checkAABBCollision, isFullyContained } from '../utils/footprintCollision';
import { exportDrillTemplate } from '../utils/drillTemplateExport';

export const Arena3D = ({ nodes = [] }) => {
  const mountRef = useRef(null);
  const [chassisFile, setChassisFile] = useState(null);
  const [chassisMesh, setChassisMesh] = useState(null);
  const [chassisSize, setChassisSize] = useState({ width_mm: 100, height_mm: 100, depth_mm: 10 });
  const [components3D, setComponents3D] = useState([]);
  const [selectedCompId, setSelectedCompId] = useState(null);
  const [warnings, setWarnings] = useState([]);

  // Filter components that have footprints
  const activeComponents = nodes.map(n => ({
    id: n.id,
    name: n.data?.label || 'Componente',
    footprint: n.data?.footprint
  }));

  const componentsWithFootprint = activeComponents.filter(c => c.footprint && c.footprint.width_mm > 0);
  const componentsWithoutFootprint = activeComponents.filter(c => !c.footprint || c.footprint.width_mm <= 0);

  // Generate warning logs (P-7)
  useEffect(() => {
    const list = componentsWithoutFootprint.map(c => `[AVISO]: Componente "${c.name}" não possui dados de footprint 3D.`);
    setWarnings(list);
  }, [nodes]);

  // Keep track of positions of placed components (x, y relative to top-left of chassis)
  const [positions, setPositions] = useState({});

  useEffect(() => {
    // Initialize positions if not present
    const newPos = { ...positions };
    let changed = false;
    componentsWithFootprint.forEach(c => {
      if (!newPos[c.id]) {
        newPos[c.id] = { x: 10, y: 10, z: 0 };
        changed = true;
      }
    });
    if (changed) {
      setPositions(newPos);
    }
  }, [nodes]);

  // Collision status check helper
  const getCollisionStatus = (compId) => {
    const comp = componentsWithFootprint.find(c => c.id === compId);
    if (!comp || !positions[compId]) return 'clean';

    const pos = positions[compId];
    const fp = comp.footprint;

    // Component box bounds
    const box1 = {
      minX: pos.x,
      maxX: pos.x + fp.width_mm,
      minY: pos.y,
      maxY: pos.y + fp.height_mm,
      minZ: pos.z,
      maxZ: pos.z + fp.depth_mm
    };

    // 1. Check if it's within the chassis boundaries
    const chassisBox = {
      minX: 0,
      maxX: chassisSize.width_mm,
      minY: 0,
      maxY: chassisSize.height_mm,
      minZ: -chassisSize.depth_mm,
      maxZ: 100 // high enough
    };

    if (!isFullyContained(box1, chassisBox)) {
      return 'collision';
    }

    // 2. Check collision with other components
    for (const other of componentsWithFootprint) {
      if (other.id === compId) continue;
      const otherPos = positions[other.id];
      if (!otherPos) continue;
      const otherFp = other.footprint;

      const box2 = {
        minX: otherPos.x,
        maxX: otherPos.x + otherFp.width_mm,
        minY: otherPos.y,
        maxY: otherPos.y + otherFp.height_mm,
        minZ: otherPos.z,
        maxZ: otherPos.z + otherFp.depth_mm
      };

      if (checkAABBCollision(box1, box2)) {
        return 'collision';
      }
    }

    return 'clean';
  };

  useEffect(() => {
    if (!mountRef.current) return;

    // --- Scene Setup ---
    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020617); // slate-950

    const camera = new THREE.PerspectiveCamera(45, width / height, 1, 1000);
    camera.position.set(0, 150, 200);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    mountRef.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    // --- Lighting ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(100, 150, 50);
    scene.add(dirLight);

    // --- Grid / Floor (Chassis visual bounding box) ---
    const sizeW = chassisSize.width_mm;
    const sizeH = chassisSize.height_mm;
    
    // Representative bounding box of the chassis
    const gridGeo = new THREE.BoxGeometry(sizeW, chassisSize.depth_mm, sizeH);
    const gridMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2,
      transparent: true,
      opacity: 0.4
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    // Center it on floor
    gridMesh.position.set(sizeW / 2, -chassisSize.depth_mm / 2, sizeH / 2);
    scene.add(gridMesh);

    // Bounding Box outline helper
    const gridOutlineGeo = new THREE.EdgesGeometry(gridGeo);
    const gridOutlineMat = new THREE.LineBasicMaterial({ color: 0x334155, linewidth: 2 });
    const gridOutline = new THREE.LineSegments(gridOutlineGeo, gridOutlineMat);
    gridOutline.position.copy(gridMesh.position);
    scene.add(gridOutline);

    // --- Render STL Chassis if loaded ---
    let localChassis = null;
    if (chassisFile) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const geometry = new STLLoader().parse(e.target.result);
          geometry.computeBoundingBox();
          
          // Compute real dimensions from STL
          const bb = geometry.boundingBox;
          const w = bb.max.x - bb.min.x;
          const h = bb.max.y - bb.min.y;
          const d = bb.max.z - bb.min.z;
          setChassisSize({ width_mm: w || 100, height_mm: h || 100, depth_mm: d || 10 });

          const material = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            transparent: true,
            opacity: 0.7,
            roughness: 0.4
          });
          localChassis = new THREE.Mesh(geometry, material);
          
          // Align bottom of chassis with Y=0
          localChassis.position.set(-bb.min.x, -bb.min.y - d, -bb.min.z);
          scene.add(localChassis);
        } catch (err) {
          console.error("Erro ao processar STL:", err);
        }
      };
      reader.readAsArrayBuffer(chassisFile);
    }

    // --- Render Component Footprints ---
    const meshes = [];
    componentsWithFootprint.forEach(c => {
      const pos = positions[c.id] || { x: 10, y: 10, z: 0 };
      const fp = c.footprint;

      const geometry = new THREE.BoxGeometry(fp.width_mm, fp.depth_mm, fp.height_mm);
      const isColliding = getCollisionStatus(c.id) === 'collision';

      const color = isColliding ? 0xef4444 : 0x10b981; // red vs green
      const material = new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity: 0.6,
        roughness: 0.3
      });

      const mesh = new THREE.Mesh(geometry, material);
      // Place relative to the chassis top-left origin (X goes right, Z goes down in 2D top view, mapped to Z inside ThreeJS)
      // Mesh anchor is in the center of BoxGeometry
      mesh.position.set(
        pos.x + fp.width_mm / 2,
        pos.z + fp.depth_mm / 2,
        pos.y + fp.height_mm / 2
      );

      scene.add(mesh);
      meshes.push(mesh);

      // Add a simple wireframe outline for premium aesthetic
      const outlineGeo = new THREE.EdgesGeometry(geometry);
      const outlineMat = new THREE.LineBasicMaterial({ color: isColliding ? 0xff0000 : 0x00ff00, linewidth: 2 });
      const outline = new THREE.LineSegments(outlineGeo, outlineMat);
      outline.position.copy(mesh.position);
      scene.add(outline);
    });

    // --- Animation Loop ---
    let animationFrameId;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // --- Cleanup ---
    return () => {
      cancelAnimationFrame(animationFrameId);
      controls.dispose();
      renderer.dispose();
      if (mountRef.current) {
        mountRef.current.innerHTML = '';
      }
    };
  }, [chassisFile, chassisSize, componentsWithFootprint, positions]);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setChassisFile(e.target.files[0]);
    }
  };

  const updateCoordinates = (compId, axis, val) => {
    setPositions(prev => ({
      ...prev,
      [compId]: {
        ...prev[compId],
        [axis]: parseFloat(val) || 0
      }
    }));
  };

  const handleExportSVG = () => {
    const placed = componentsWithFootprint.map(c => ({
      name: c.name,
      x: positions[c.id]?.x || 0,
      y: positions[c.id]?.y || 0,
      footprint: c.footprint
    }));

    const svgString = exportDrillTemplate(chassisSize, placed);
    
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `template_furacao_${Date.now()}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 font-sans text-slate-200 overflow-hidden">
      {/* Top action bar */}
      <div className="bg-slate-900 border-b border-slate-800 p-4 flex flex-wrap justify-between items-center gap-4 shrink-0">
        <div className="flex items-center gap-4">
          <label className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs px-4 py-2 rounded-lg cursor-pointer transition-all flex items-center gap-2 font-bold uppercase tracking-wider">
            📂 Importar Chassi (.stl)
            <input type="file" accept=".stl" onChange={handleFileChange} className="hidden" />
          </label>
          <span className="text-[10px] text-slate-400 font-mono">
            {chassisFile ? `Arquivo: ${chassisFile.name}` : 'Nenhum chassi STL importado (usando gabarito padrão)'}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-black">
            Dimensões: {chassisSize.width_mm.toFixed(1)} x {chassisSize.height_mm.toFixed(1)} mm
          </span>
          <button 
            onClick={handleExportSVG} 
            disabled={componentsWithFootprint.length === 0}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs px-5 py-2 rounded-lg font-bold transition-all flex items-center gap-2 uppercase cursor-pointer"
          >
            💾 Exportar Furação (.svg)
          </button>
        </div>
      </div>

      {/* Main Workspace Area (3D + Control panel side-by-side) */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Side: ThreeJS Scene Container */}
        <div className="flex-1 h-full relative" ref={mountRef} />

        {/* Right Side: Position Configurator and Warnings */}
        <div className="w-80 border-l border-slate-800 bg-slate-900/60 backdrop-blur-md p-4 overflow-y-auto flex flex-col gap-4">
          <div>
            <h3 className="text-xs font-black tracking-widest text-slate-400 uppercase mb-2">Posicionamento 3D</h3>
            {componentsWithFootprint.length === 0 ? (
              <p className="text-[10px] font-mono text-slate-500 italic">Adicione componentes com footprint à bancada para calibrar posições.</p>
            ) : (
              <div className="space-y-4">
                {componentsWithFootprint.map(c => {
                  const pos = positions[c.id] || { x: 10, y: 10, z: 0 };
                  const isColliding = getCollisionStatus(c.id) === 'collision';

                  return (
                    <div 
                      key={c.id} 
                      onClick={() => setSelectedCompId(c.id)}
                      className={`p-3 rounded-lg border transition-all cursor-pointer ${
                        selectedCompId === c.id 
                          ? 'bg-slate-800 border-emerald-500/50' 
                          : 'bg-slate-950/40 border-slate-850 hover:border-slate-800'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-slate-200">{c.name}</span>
                        <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                          isColliding 
                            ? 'bg-red-500/10 text-red-400 border border-red-500/20' 
                            : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {isColliding ? 'COLISÃO' : 'OK'}
                        </span>
                      </div>

                      {/* Coordinates calibration sliders */}
                      <div className="space-y-2 text-[10px] font-mono text-slate-400">
                        <div className="flex items-center gap-2">
                          <span className="w-4">X:</span>
                          <input 
                            type="range" 
                            min="0" 
                            max={chassisSize.width_mm - c.footprint.width_mm} 
                            value={pos.x} 
                            onChange={(e) => updateCoordinates(c.id, 'x', e.target.value)}
                            className="flex-1 accent-emerald-500 h-1 bg-slate-800 rounded appearance-none"
                          />
                          <span className="w-8 text-right font-bold text-slate-300">{pos.x.toFixed(0)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-4">Y:</span>
                          <input 
                            type="range" 
                            min="0" 
                            max={chassisSize.height_mm - c.footprint.height_mm} 
                            value={pos.y} 
                            onChange={(e) => updateCoordinates(c.id, 'y', e.target.value)}
                            className="flex-1 accent-emerald-500 h-1 bg-slate-800 rounded appearance-none"
                          />
                          <span className="w-8 text-right font-bold text-slate-300">{pos.y.toFixed(0)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Warnings log (P-7) */}
          <div className="border-t border-slate-800 pt-4 mt-auto">
            <h3 className="text-xs font-black tracking-widest text-amber-500 uppercase mb-2">Logs Dimensionais</h3>
            {warnings.length === 0 ? (
              <p className="text-[10px] font-mono text-emerald-400 italic">[OK] Todas as peças da bancada possuem dados 3D.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {warnings.map((warn, i) => (
                  <div key={i} className="text-[9px] font-mono text-amber-500/80 bg-amber-500/5 px-2 py-1 rounded border border-amber-500/10">
                    {warn}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default Arena3D;
