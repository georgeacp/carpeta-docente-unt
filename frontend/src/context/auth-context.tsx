"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useNavigationGuard } from "@/context/navigation-guard";
import { useRouter } from "next/navigation";
import { apiDemoLogin, apiFetchUsuario, apiLogin, apiLogout, Usuario } from "@/lib/api";
import { ApiError } from "@/lib/api-error";

interface AuthContextType {
  usuario: Usuario | null;
  cargando: boolean;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  loginWithDemoAccount: (rol: "docente" | "revisor" | "admin") => Promise<void>;
  logout: () => void;
  logoutAllSessions: () => Promise<boolean>;
  refreshUsuario: (signal?: AbortSignal) => Promise<void>;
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

  useEffect(() => {
    const savedUser = localStorage.getItem("unt_user");
    const savedToken = localStorage.getItem("unt_jwt_token");

    if (savedUser && savedToken) {
      try {
        setUsuario(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem("unt_user");
        localStorage.removeItem("unt_jwt_token");
      }
    }

    setCargando(false);
  }, []);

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
    localStorage.setItem("unt_jwt_token", res.access_token);
    localStorage.setItem("unt_user", JSON.stringify(res.usuario));
    setUsuario(res.usuario);
    redirectByRole(res.usuario.rol);
  };

  const loginWithDemoAccount = async (rol: "docente" | "revisor" | "admin") => {
    const res = await apiDemoLogin(rol);
    localStorage.setItem("unt_jwt_token", res.access_token);
    localStorage.setItem("unt_user", JSON.stringify(res.usuario));
    setUsuario(res.usuario);
    redirectByRole(res.usuario.rol);
  };

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem("unt_jwt_token");
    localStorage.removeItem("unt_user");
    setUsuario(null);
    router.push("/login");
  }, [router]);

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
      localStorage.setItem("unt_jwt_token", token);
      if (updatedUser) {
        localStorage.setItem("unt_user", JSON.stringify(updatedUser));
        setUsuario(updatedUser);
      }
      return true;
    },
    [],
  );

  const refreshUsuario = useCallback(async (signal?: AbortSignal) => {
    const token = localStorage.getItem("unt_jwt_token");
    const actual = await apiFetchUsuario(signal);

    if (!signal?.aborted && token && token === localStorage.getItem("unt_jwt_token")) {
      localStorage.setItem("unt_user", JSON.stringify(actual));
      setUsuario(actual);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        cargando,
        loginWithCredentials,
        loginWithDemoAccount,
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
