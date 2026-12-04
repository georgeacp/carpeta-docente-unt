"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
import { useAuth } from "@/context/auth-context";
import { FieldError, FieldLabel } from "@/components/tailgrids/core/field";
import { Input } from "@/components/tailgrids/core/input";
import { TextField } from "@/components/tailgrids/core/text-field";
import { apiCrearUsuario, type CatalogoAdmin } from "@/lib/api";

export function CrearUsuarioForm({
  catalogo,
  onCreated,
  onCancel,
}: {
  catalogo: CatalogoAdmin;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const usuario = useSubmission();
  const { usuario: cuenta } = useAuth();
  const [usrNombre, setUsrNombre] = useState("");
  const [usrEmail, setUsrEmail] = useState("");
  const [usrRol, setUsrRol] = useState("docente");
  const [password, setPassword] = useState("");
  const [usrCategoria, setUsrCategoria] = useState(
    "Docente Ordinario - Auxiliar TC",
  );

  const handleCrearUsuario = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    await usuario.run(async () => {
      await apiCrearUsuario({
        nombre: usrNombre,
        email: usrEmail,
        rol: usrRol,
        escuela: cuenta?.escuela ?? "Ingeniería de Sistemas",
        categoria: usrCategoria,
        password: password || undefined,
      });
      toast.success("Usuario institucional creado correctamente.");
      onCreated();
    });
  };

  return (
    <AdminForm
      id="usuario"
      state={usuario}
      onSubmit={handleCrearUsuario}
      className="space-y-3"
    >
      <div>
        <label
          htmlFor="admin-usrNombre"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Grado y Apellidos/Nombres
        </label>
        <input
          id="admin-usrNombre"
          aria-describedby="usuario-feedback"
          type="text"
          value={usrNombre}
          onChange={(e) => setUsrNombre(e.target.value)}
          required
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label
            htmlFor="admin-usrEmail"
            className="mb-1 block text-sm font-medium text-text-secondary"
          >
            Correo @unitru.edu.pe
          </label>
          <input
            id="admin-usrEmail"
            aria-describedby="usuario-feedback"
            type="email"
            value={usrEmail}
            onChange={(e) => setUsrEmail(e.target.value)}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label
            htmlFor="admin-usrRol"
            className="mb-1 block text-sm font-medium text-text-secondary"
          >
            Rol
          </label>
          <select
            id="admin-usrRol"
            aria-describedby="usuario-feedback"
            value={usrRol}
            onChange={(e) => setUsrRol(e.target.value)}
            className={inputClass + " pr-9"}
          >
            <option value="docente">Docente</option>
            <option value="revisor">Revisor</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>
      <div>
        <label
          htmlFor="admin-usrCategoria"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Categoría Docente
        </label>
        <input
          id="admin-usrCategoria"
          aria-describedby="usuario-feedback"
          type="text"
          value={usrCategoria}
          onChange={(e) => setUsrCategoria(e.target.value)}
          className={inputClass}
        />
      </div>
      {catalogo.demo_enabled === false && (
        <TextField
          className="gap-1"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          required
          minLength={12}
          validationBehavior="native"
        >
          <FieldLabel>Contraseña inicial (mínimo 12 caracteres)</FieldLabel>
          <Input aria-describedby="usuario-feedback" className="min-h-11 w-full" />
          <FieldError />
        </TextField>
      )}
      <AdminCreateActions onCancel={onCancel}>Registrar Usuario</AdminCreateActions>
    </AdminForm>
  );
}
