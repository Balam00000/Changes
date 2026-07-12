import React, { createContext, useContext, useReducer, useCallback, ReactNode } from 'react';
import { User } from '../types';

export interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
}

export type AuthAction =
  | { type: 'LOGIN'; token: string; user: User }
  | { type: 'UPDATE_USER'; user: Partial<User> }
  | { type: 'LOGOUT' };

interface AuthContextType extends AuthState {
  login: (token: string, user: User) => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

// ── Load persisted auth state ─────────────────────────────────────────────────
function loadInitialState(): AuthState {
  try {
    const token = localStorage.getItem('tv_token');
    const user = JSON.parse(localStorage.getItem('tv_user') || 'null') as User | null;
    return { token, user, isAuthenticated: !!token && !!user };
  } catch {
    return { token: null, user: null, isAuthenticated: false };
  }
}

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'LOGIN':
      return { token: action.token, user: action.user, isAuthenticated: true };
    case 'UPDATE_USER':
      return state.user
        ? { ...state, user: { ...state.user, ...action.user } as User }
        : state;
    case 'LOGOUT':
      return { token: null, user: null, isAuthenticated: false };
    default:
      return state;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, undefined, loadInitialState);

  const login = useCallback((token: string, user: User) => {
    localStorage.setItem('tv_token', token);
    localStorage.setItem('tv_user', JSON.stringify(user));
    dispatch({ type: 'LOGIN', token, user });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('tv_token');
    localStorage.removeItem('tv_user');
    dispatch({ type: 'LOGOUT' });
  }, []);

  const updateUser = useCallback((user: Partial<User>) => {
    if (state.user) {
      const updated = { ...state.user, ...user } as User;
      localStorage.setItem('tv_user', JSON.stringify(updated));
      dispatch({ type: 'UPDATE_USER', user });
    }
  }, [state.user]);

  return (
    <AuthContext.Provider value={{ ...state, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
