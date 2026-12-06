"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
import { SelectField } from "@/components/common/select-field";
import { useAuth } from "@/context/auth-context";
import { FieldError, FieldLabel } from "@/components/tailgrids/core/field";
import { Input } from "@/components/tailgrids/core/input";
import { TextField } from "@/components/tailgrids/core/text-field";
import { apiCrearUsuario, type Usuario } from "@/lib/api";
import {
  getCategoryLabelForRole,
  getCategoryOptionsForRole,
  getDefaultCategoryForRole,
  isCategoryValidForRole,
} from "@/lib/user-categories";

export function CrearUsuarioForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel: () => void;
}) {
  const usuario = useSubmission();
  const { usuario: cuenta } = useAuth();
  const [usrNombre, setUsrNombre] = useState("");
  const [usrEmail, setUsrEmail] = useState("");
  const [usrRol, setUsrRol] = useState<Usuario["rol"]>("docente");
  const [password, setPassword] = useState("");
  const [usrCategoria, setUsrCategoria] = useState(
    getDefaultCategoryForRole("docente"),
  );

  const handleRolChange = (value: string) => {
    const nextRol = value as Usuario["rol"];
    setUsrRol(nextRol);
    if (!isCategoryValidForRole(nextRol, usrCategoria)) {
      setUsrCategoria(getDefaultCategoryForRole(nextRol));
    }
  };

  const handleCrearUsuario = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    await usuario.run(async () => {
      await apiCrearUsuario({
        nombre: usrNombre,
        email: usrEmail,
        rol: usrRol,
        escuela: cuenta?.escuela ?? "Ingeniería de Sistemas",
        categoria: usrCategoria,
        password,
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
          <SelectField
            id="admin-usrRol"
            aria-describedby="usuario-feedback"
            label="Rol"
            value={usrRol}
            onChange={handleRolChange}
            options={[
              { id: "docente", nombre: "Docente" },
              { id: "revisor", nombre: "Revisor" },
              { id: "admin", nombre: "Admin" },
            ]}
          />
        </div>
      </div>
      <div>
        <SelectField
          id="admin-usrCategoria"
          aria-describedby="usuario-feedback"
          label={getCategoryLabelForRole(usrRol)}
          value={usrCategoria}
          onChange={setUsrCategoria}
          options={getCategoryOptionsForRole(usrRol)}
          required
        />
      </div>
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
      <AdminCreateActions onCancel={onCancel}>Registrar Usuario</AdminCreateActions>
    </AdminForm>
  );
}
