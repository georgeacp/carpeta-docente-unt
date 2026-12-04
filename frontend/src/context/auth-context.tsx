"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigationGuard } from "@/context/navigation-guard";
import { useRouter } from "next/navigation";
import { apiFetchUsuario, apiLogin, apiLogout, Usuario } from "@/lib/api";
import { ApiError } from "@/lib/api-error";

interface AuthContextType {
  usuario: Usuario | null;
  cargando: boolean;
  querySession: { id: number; signal: AbortSignal };
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  logout: () => void;
  logoutAllSessions: () => Promise<boolean>;
  refreshUsuario: (signal?: AbortSignal) => Promise<Usuario>;
  updateSessionToken: (
    token: string,
    updatedUser?: Usuario,
    expectedCurrentToken?: string | null,
  ) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const router = useRouter();
  const { navigate } = useNavigationGuard();

  const client = useQueryClient();
  const [querySession, setQuerySession] = useState(() => ({ id: 0, controller: new AbortController() }));
  const currentSession = useRef(querySession);
  const rotateQuerySession = useCallback(() => {
    currentSession.current.controller.abort();
    client.removeQueries({ queryKey: ["institutional"] });
    const next = { id: currentSession.current.id + 1, controller: new AbortController() };
    currentSession.current = next;
    setQuerySession(next);
  }, [client]);

  useEffect(() => {
    const restore = () => {
      const savedUser = localStorage.getItem("unt_user");
      const savedToken = localStorage.getItem("unt_jwt_token");
      try {
        setUsuario(savedUser && savedToken ? JSON.parse(savedUser) : null);
      } catch {
        localStorage.removeItem("unt_user");
        localStorage.removeItem("unt_jwt_token");
        setUsuario(null);
      }
    };

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      restore();
      setCargando(false);
    });
    const syncSession = (event: StorageEvent) => {
      if (event.key !== "unt_jwt_token" && event.key !== null) return;
      rotateQuerySession();
      restore();
    };
    window.addEventListener("storage", syncSession);
    return () => {
      active = false;
      window.removeEventListener("storage", syncSession);
    };
  }, [rotateQuerySession]);

  const redirectByRole = (rol: string) => {
    if (rol === "revisor") {
      router.push("/revisor");
    } else if (rol === "admin") {
      router.push("/admin");
    } else {
      router.push("/docente");
    }
  };

  const loginWithCredentials = async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    rotateQuerySession();
    localStorage.setItem("unt_jwt_token", res.access_token);
    localStorage.setItem("unt_user", JSON.stringify(res.usuario));
    setUsuario(res.usuario);
    redirectByRole(res.usuario.rol);
  };

  const clearLocalSession = useCallback(() => {
    rotateQuerySession();
    localStorage.removeItem("unt_jwt_token");
    localStorage.removeItem("unt_user");
    setUsuario(null);
    router.push("/login");
  }, [rotateQuerySession, router]);

  const logout = () => navigate(() => {
    clearLocalSession();
  });

  const logoutAllSessions = async () => {
    const token = localStorage.getItem("unt_jwt_token");
    let revoked = true;
    try {
      await apiLogout();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        throw error;
      }
      revoked = false;
    }
    navigate(() => {
      if (localStorage.getItem("unt_jwt_token") === token) {
        clearLocalSession();
      }
    });
    return revoked;
  };

  const updateSessionToken = useCallback(
    (
      token: string,
      updatedUser?: Usuario,
      expectedCurrentToken?: string | null,
    ) => {
      if (
        expectedCurrentToken !== undefined &&
        (!expectedCurrentToken ||
          localStorage.getItem("unt_jwt_token") !== expectedCurrentToken)
      ) {
        return false;
      }
      rotateQuerySession();
      localStorage.setItem("unt_jwt_token", token);
      if (updatedUser) {
        localStorage.setItem("unt_user", JSON.stringify(updatedUser));
        setUsuario(updatedUser);
      }
      return true;
    },
    [rotateQuerySession],
  );

  const refreshUsuario = useCallback(async (signal?: AbortSignal) => {
    const token = localStorage.getItem("unt_jwt_token");
    const actual = await apiFetchUsuario(signal);

    if (!signal?.aborted && token && token === localStorage.getItem("unt_jwt_token")) {
      if (usuario && (usuario.id !== actual.id || usuario.rol !== actual.rol || usuario.escuela !== actual.escuela)) {
        rotateQuerySession();
      }
      localStorage.setItem("unt_user", JSON.stringify(actual));
      setUsuario(actual);
    }
    return actual;
  }, [rotateQuerySession, usuario]);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        cargando,
        querySession: { id: querySession.id, signal: querySession.controller.signal },
        loginWithCredentials,
        logout,
        logoutAllSessions,
        refreshUsuario,
        updateSessionToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de un AuthProvider");
  }

  return ctx;
}
