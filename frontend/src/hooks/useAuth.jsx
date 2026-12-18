import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('studyai_user');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const token = localStorage.getItem('studyai_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const [profile, ai] = await Promise.all([authApi.me(), authApi.aiStatus()]);
      setUser(profile);
      localStorage.setItem('studyai_user', JSON.stringify(profile));
      setAiStatus(ai);
    } catch {
      localStorage.removeItem('studyai_token');
      localStorage.removeItem('studyai_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    localStorage.setItem('studyai_token', res.access_token);
    localStorage.setItem('studyai_user', JSON.stringify(res.user));
    setUser(res.user);
    try {
      const ai = await authApi.aiStatus();
      setAiStatus(ai);
    } catch {
      // ignore non-critical status fetch
    }
    return res.user;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    localStorage.setItem('studyai_token', res.access_token);
    localStorage.setItem('studyai_user', JSON.stringify(res.user));
    setUser(res.user);
    try {
      const ai = await authApi.aiStatus();
      setAiStatus(ai);
    } catch {
      // ignore
    }
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem('studyai_token');
    localStorage.removeItem('studyai_user');
    setUser(null);
    setAiStatus(null);
  };

  const refreshUser = async () => {
    const profile = await authApi.me();
    setUser(profile);
    localStorage.setItem('studyai_user', JSON.stringify(profile));
    return profile;
  };

  return (
    <AuthContext.Provider value={{ user, aiStatus, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
