import { useEffect, useRef, useCallback } from 'react';

export function useWebSocket(url, onMessage) {
    const wsRef = useRef(null);
    const retryRef = useRef(0);
    const timerRef = useRef(null);

    const connect = useCallback(() => {
        // Se já estiver conectado ou conectando, ignora
        if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
            retryRef.current = 0;
            console.log("🔌 [WebSocket]: Conectado com sucesso a", url);
        };

        ws.onmessage = onMessage;

        ws.onclose = (event) => {
            console.log(`🔌 [WebSocket]: Fechado (${event.code}). Tentando reconexão...`);
            const delay = Math.min(1000 * 2 ** retryRef.current, 30000);
            retryRef.current += 1;
            timerRef.current = setTimeout(connect, delay);
        };

        ws.onerror = (error) => {
            console.error("🔌 [WebSocket]: Erro detectado:", error);
            ws.close();
        };
    }, [url, onMessage]);

    useEffect(() => {
        connect();
        return () => {
            clearTimeout(timerRef.current);
            if (wsRef.current) {
                wsRef.current.onclose = null; // evita loop de reconnect ao desmontar
                wsRef.current.close();
            }
        };
    }, [connect]);

    return wsRef;
}
