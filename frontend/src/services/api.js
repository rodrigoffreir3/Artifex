import axios from 'axios';

// Instância centralizada do Axios para o Maker Lab (padrão AppFitness)
const api = axios.create({
  baseURL: typeof window !== 'undefined' && window.location ? `http://${window.location.hostname}:5000` : 'http://localhost:5000',
});

// Interceptor de Requisição: Injeta o token JWT persistido no localStorage
api.interceptors.request.use(
  (config) => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('maker_token') : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor de Resposta: Trata expiração de sessão e erros 401 de forma segura
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, config } = error.response;
      const isAuthRoute = config.url?.includes('/auth/login') || config.url?.includes('/auth/register');

      // Se der 401 fora das rotas de login/cadastro, limpa a sessão para evitar loops
      if (status === 401 && !isAuthRoute) {
        console.warn("[Auth]: Sessão expirada ou inválida. Limpando credenciais...");
        localStorage.removeItem('maker_token');
        localStorage.removeItem('maker_username');
        window.dispatchEvent(new Event('maker_auth_logout'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
