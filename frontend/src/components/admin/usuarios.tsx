"use client";

import { useState } from "react";
import { useI18n } from "@/context/i18n-context";
import { useAuth } from "@/context/auth-context";
import { AdminForm } from "./admin-form";
import { useSubmission } from "@/hooks/use-submission";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardHeader, CardTitle } from "@/components/tailgrids/core/card";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import { FieldError, FieldLabel } from "@/components/tailgrids/core/field";
import { Input } from "@/components/tailgrids/core/input";
import { TextField } from "@/components/tailgrids/core/text-field";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import {
  CatalogoAdmin,
  Usuario,
  apiActualizarUsuario,
  apiCrearUsuario,
  apiRestablecerContrasenaUsuario,
} from "@/lib/api";
import { toast } from "sonner";

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

export function Usuarios({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const usuario = useSubmission();
  const { usuario: cuenta } = useAuth();
  const [usrNombre, setUsrNombre] = useState("");
  const [usrEmail, setUsrEmail] = useState("");
  const [usrRol, setUsrRol] = useState("docente");
  const [password, setPassword] = useState("");
  const [usrCategoria, setUsrCategoria] = useState(
    "Docente Ordinario - Auxiliar TC",
  );
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [reseteando, setReseteando] = useState<Usuario | null>(null);

  const handleCrearUsuario = async (e: React.FormEvent) => {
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
      setUsrNombre("");
      setUsrEmail("");
      setPassword("");
      toast.success("Usuario institucional creado correctamente.");
      onUpdated();
    });
  };

  const toggleActivo = async (u: Usuario) => {
    try {
      const nuevoEstado = !(u.activo ?? true);
      await apiActualizarUsuario(u.id, {
        nombre: u.nombre,
        email: u.email,
        rol: u.rol,
        escuela: u.escuela,
        categoria: u.categoria ?? "Docente Ordinario",
        activo: nuevoEstado,
      });
      toast.success(
        nuevoEstado
          ? `Cuenta de ${u.nombre} activada.`
          : `Cuenta de ${u.nombre} desactivada.`,
      );
      onUpdated();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo cambiar el estado.",
      );
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="mb-4">
          <CardTitle>Registrar Docente / Revisor (@unitru.edu.pe)</CardTitle>
        </CardHeader>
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
                className={inputClass}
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
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="min-h-11 w-full"
          >
            Registrar Usuario
          </Button>
        </AdminForm>
      </Card>

      <Card>
        <CardHeader className="mb-3">
          <CardTitle>
            Usuarios Institucionales ({catalogo?.usuarios.length || 0})
          </CardTitle>
        </CardHeader>
        <TableRoot>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!catalogo.usuarios.length && (
              <TableRow>
                <TableCell colSpan={5}>{t("modules.emptyCatalog")}</TableCell>
              </TableRow>
            )}
            {catalogo?.usuarios.map((u) => {
              const activo = u.activo ?? true;
              const esCuentaPropia = cuenta?.id === u.id;
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium text-text-primary">
                    <div>{u.nombre}</div>
                    {u.categoria && (
                      <div className="text-xs text-text-tertiary">{u.categoria}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-text-secondary">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <Badge color="gray" size="sm">
                      {u.rol.toUpperCase()}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge color={activo ? "success" : "warning"} size="sm">
                      {activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2">
                      <Button
                        size="xs"
                        appearance="outline"
                        className="min-h-11"
                        onPress={() => setEditando(u)}
                      >
                        Editar
                      </Button>
                      <Button
                        size="xs"
                        appearance="outline"
                        className="min-h-11"
                        onPress={() => setReseteando(u)}
                      >
                        Clave
                      </Button>
                      <Button
                        size="xs"
                        variant={activo ? "danger" : "primary"}
                        appearance="outline"
                        className="min-h-11"
                        isDisabled={esCuentaPropia && activo}
                        onPress={() => void toggleActivo(u)}
                      >
                        {activo ? "Desactivar" : "Activar"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </TableRoot>
      </Card>

      <Dialog
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
        className="max-h-[90vh] overflow-y-auto"
      >
        {editando && (
          <EditUsuarioDialog
            key={editando.id}
            item={editando}
            esCuentaPropia={cuenta?.id === editando.id}
            onClose={() => setEditando(null)}
            onSaved={() => {
              setEditando(null);
              onUpdated();
            }}
          />
        )}
      </Dialog>

      <Dialog
        isOpen={reseteando !== null}
        onOpenChange={(open) => {
          if (!open) setReseteando(null);
        }}
      >
        {reseteando && (
          <ResetPasswordDialog
            key={reseteando.id}
            item={reseteando}
            demoEnabled={catalogo.demo_enabled === true}
            onClose={() => setReseteando(null)}
            onSaved={() => {
              setReseteando(null);
              onUpdated();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function EditUsuarioDialog({
  item,
  esCuentaPropia,
  onClose,
  onSaved,
}: {
  item: Usuario;
  esCuentaPropia: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nombre, setNombre] = useState(item.nombre);
  const [email, setEmail] = useState(item.email);
  const [rol, setRol] = useState<Usuario["rol"]>(item.rol);
  const [escuela, setEscuela] = useState(item.escuela || "Ingeniería de Sistemas");
  const [categoria, setCategoria] = useState(item.categoria ?? "Docente Ordinario");
  const [activo, setActivo] = useState(item.activo ?? true);
  const state = useSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      await apiActualizarUsuario(item.id, {
        nombre,
        email,
        rol,
        escuela,
        categoria,
        activo,
      });
      toast.success("Usuario actualizado.");
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>Editar usuario</DialogTitle>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="edit-usr-nombre" className="mb-1 block text-sm font-medium text-text-secondary">
            Nombre completo
          </label>
          <input
            id="edit-usr-nombre"
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-usr-email" className="mb-1 block text-sm font-medium text-text-secondary">
              Correo institucional
            </label>
            <input
              id="edit-usr-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-usr-rol" className="mb-1 block text-sm font-medium text-text-secondary">
              Rol
            </label>
            <select
              id="edit-usr-rol"
              value={rol}
              disabled={esCuentaPropia}
              onChange={(e) => setRol(e.target.value as Usuario["rol"])}
              className={inputClass}
            >
              <option value="docente">Docente</option>
              <option value="revisor">Revisor</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-usr-escuela" className="mb-1 block text-sm font-medium text-text-secondary">
              Escuela
            </label>
            <input
              id="edit-usr-escuela"
              type="text"
              required
              value={escuela}
              onChange={(e) => setEscuela(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-usr-categoria" className="mb-1 block text-sm font-medium text-text-secondary">
              Categoría
            </label>
            <input
              id="edit-usr-categoria"
              type="text"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
          <input
            type="checkbox"
            checked={activo}
            disabled={esCuentaPropia}
            onChange={(e) => setActivo(e.target.checked)}
            className="size-4 rounded border-input-border"
          />
          Cuenta activa
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" className="min-h-11" isDisabled={state.pending} onPress={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" className="min-h-11" isDisabled={state.pending}>
            {state.pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </>
  );
}

function ResetPasswordDialog({
  item,
  demoEnabled,
  onClose,
  onSaved,
}: {
  item: Usuario;
  demoEnabled: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [password, setPassword] = useState("");
  const state = useSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      await apiRestablecerContrasenaUsuario(item.id, password);
      toast.success(`Contraseña de ${item.nombre} restablecida. Sus sesiones previas fueron cerradas.`);
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>Restablecer contraseña</DialogTitle>
      <p className="mt-2 text-sm text-text-secondary">
        Define una nueva contraseña para {item.nombre} ({item.email}). Sus sesiones activas se cerrarán.
      </p>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="reset-usr-password" className="mb-1 block text-sm font-medium text-text-secondary">
            {demoEnabled ? "Nueva contraseña" : "Nueva contraseña (mínimo 12 caracteres)"}
          </label>
          <input
            id="reset-usr-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={demoEnabled ? 1 : 12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" isDisabled={state.pending} onPress={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" className="min-h-11" isDisabled={state.pending}>
            {state.pending ? "Guardando…" : "Restablecer contraseña"}
          </Button>
        </div>
      </form>
    </>
  );
}
