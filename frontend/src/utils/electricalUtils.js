export const checkElectricalFaults = (nodes, edges, setNodes, setLogs, isSimulating, setIsSimulating, socketRef, activeProjectId) => {
  let hasShortCircuit = false;
  let burnedNodeIds = new Set();
  let logMsgs = [];

  edges.forEach(edge => {
    // 1. Curto-Circuito: Ligação direta entre energia e terra
    const isPower = edge.sourceHandle === "5V" || edge.sourceHandle === "3.3V";
    
    // Curto no microcontrolador (VCC direto no GND do próprio Arduino)
    if (isPower && (edge.targetHandle === "GND1" || edge.targetHandle === "GND2") && edge.source === edge.target) {
      hasShortCircuit = true;
      logMsgs.push("💥 [CURTO-CIRCUITO]: Conexão direta detectada entre VCC e GND na placa! Simulação suspensa para proteção física.");
    }

    // 2. LED Queimado por Sobretensão (Conexão direta de 5V ao Anodo do LED)
    if (edge.sourceHandle === "5V" && edge.targetHandle === "anode") {
      burnedNodeIds.add(edge.target);
      logMsgs.push("💥 [SOBRETENSÃO]: LED Vermelho queimou por excesso de corrente! Conectar o pino 5V diretamente ao Anodo sem um Resistor limitador queima a peça.");
    }

    // 3. Polarização Inversa no Sensor HC-SR04
    const isArduinoGnd = edge.sourceHandle === "GND1" || edge.sourceHandle === "GND2";
    if (isArduinoGnd && edge.targetHandle === "VCC") {
      burnedNodeIds.add(edge.target);
      logMsgs.push("💥 [POLARIDADE INVERSA]: O Sensor HC-SR04 foi danificado! Ligar o terminal GND da placa na entrada VCC do sensor queima a peça.");
    }
  });

  if (logMsgs.length > 0) {
    // Remove mensagens duplicadas nos logs
    setLogs(prev => {
      const uniqueNew = logMsgs.filter(msg => !prev.includes(msg));
      return [...prev, ...uniqueNew];
    });
  }

  if (burnedNodeIds.size > 0 || hasShortCircuit) {
    // Marca os nós correspondentes como danificados (burned: true) somente se houver alteração real
    setNodes(nds => {
      let changed = false;
      const updated = nds.map(node => {
        const shouldBeBurned = burnedNodeIds.has(node.id);
        if (node.data?.burned !== shouldBeBurned) {
          changed = true;
          return { ...node, data: { ...node.data, burned: shouldBeBurned } };
        }
        return node;
      });
      return changed ? updated : nds;
    });

    // Se estiver simulando e houver curto, para a simulação na hora!
    if (hasShortCircuit && isSimulating) {
      setIsSimulating(false);
      const socket = socketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ project_id: activeProjectId || 1, type: "simulation_stop", payload: "" }));
      }
    }
  } else {
    // Se não houver mais erros nem queimas, limpa o estado burned somente se algum nó estiver queimado
    setNodes(nds => {
      const hasBurnedNode = nds.some(n => n.data?.burned);
      if (!hasBurnedNode) return nds;
      return nds.map(node => {
        if (node.data?.burned) {
          return { ...node, data: { ...node.data, burned: false } };
        }
        return node;
      });
    });
  }
};
