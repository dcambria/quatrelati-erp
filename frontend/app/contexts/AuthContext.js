'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // A sessão mora no servidor (cookie HttpOnly do bit-auth): o navegador só pergunta quem é
  const loadUser = useCallback(async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user);
    } catch (error) {
      // 401 = sem sessão; a tela de login cuida do resto
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Logout: o servidor encerra a sessão e devolve a URL do end-session do bit-auth.
  // Navegação de topo (nunca fetch): o IdP precisa receber o cookie dele.
  const logout = async () => {
    let destino = '/login';
    try {
      const response = await api.post('/auth/sair', {});
      if (response.data.redirect) destino = response.data.redirect;
    } catch (error) {
      console.error('Erro no logout:', error);
    }
    setUser(null);
    window.location.assign(destino);
  };

  const isAdmin = user?.nivel === 'admin' || user?.nivel === 'superadmin';
  const isSuperAdmin = user?.nivel === 'superadmin';
  const isVendedor = user?.nivel === 'vendedor';
  // Vendedor com flag pode_visualizar_todos pode ver dados de outros vendedores (somente leitura)
  const podeVisualizarTodos = user?.pode_visualizar_todos || false;
  // Admin pode editar, vendedor com visualização pode ver mas não editar
  const canEdit = isAdmin;
  // Marcar pedido como liberado pela fábrica: admin e vendedor (o visualizador só vê)
  const canLiberar = isAdmin || isVendedor;
  // Pode ver todos os dados se for admin ou tiver a flag
  const canViewAll = isAdmin || podeVisualizarTodos;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser, // Expõe setUser para atualização do estado (ex: edição do perfil)
        loading,
        logout,
        isAuthenticated: !!user,
        isAdmin,
        isSuperAdmin,
        isVendedor,
        podeVisualizarTodos,
        canEdit,
        canLiberar,
        canViewAll,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return context;
}
