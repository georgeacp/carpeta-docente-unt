"use client";

import { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { adminInputClass as inputClass } from "./admin-form";
import { SelectField } from "@/components/common/select-field";
import { CatalogCreateAction } from "./catalog-create-action";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { CheckCircle1, Locked3, PenToSquare, Trash1, XmarkCircle } from "@tailgrids/icons";
import { useSubmission } from "@/hooks/use-submission";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardHeader, CardTitle } from "@/components/tailgrids/core/card";
import { Dialog, DialogTitle } from "@/components/common/dialog";
import { TableCell, TableRow } from "@/components/tailgrids/core/table";
import { TablaAdmin } from "./tabla-admin";
import {
  CatalogoAdmin,
  Usuario,
  apiActualizarEstadoUsuario,
  apiActualizarUsuario,
  apiEliminarUsuario,
  apiRestablecerContrasenaUsuario,
} from "@/lib/api";
import {
  getCategoryLabelForRole,
  getCategoryOptionsForRole,
  getDefaultCategoryForRole,
} from "@/lib/user-categories";
import { toast } from "sonner";

export function Usuarios({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { usuario: cuenta } = useAuth();
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [reseteando, setReseteando] = useState<Usuario | null>(null);
  const [eliminando, setEliminando] = useState<Usuario | null>(null);

  const eliminacion = useSubmission();
  const cerrarEliminacion = () => {
    if (!eliminacion.pending) setEliminando(null);
  };

  const confirmarEliminacion = async () => {
    if (!eliminando) return;
    let eliminada = false;
    await eliminacion.run(async () => {
      await apiEliminarUsuario(eliminando.id);
      eliminada = true;
    });
    if (eliminada) {
      toast.success(`Usuario ${eliminando.nombre} eliminado.`);
      setEliminando(null);
      onUpdated();
    }
  };

  const adminsActivos = catalogo.usuarios.filter(
    (item) => item.rol === "admin" && (item.activo ?? true),
  ).length;

  const cambiarEstadoUsuario = async (u: Usuario) => {
    try {
      const activo = !(u.activo ?? true);
      await apiActualizarEstadoUsuario(u.id, activo);
      toast.success(`Cuenta de ${u.nombre} ${activo ? "activada" : "desactivada"}.`);
      onUpdated();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo cambiar el estado.",
      );
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="mb-5">
          <CardTitle>Usuarios institucionales</CardTitle>
          <CatalogCreateAction section="usuarios" catalogo={catalogo} onCreated={onUpdated} />
        </CardHeader>
        <TablaAdmin titulo="Usuarios institucionales" datos={catalogo.usuarios} clase="min-w-[820px]"
          inicial={[{ id: "nombre", desc: false }]}
          columnas={[
            { id: "nombre", titulo: "Nombre completo", valor: (u) => u.nombre },
            { id: "correo", titulo: "Correo institucional" },
            { id: "rol", titulo: "Rol", valor: (u) => u.rol },
            { id: "estado", titulo: "Estado" },
            { id: "acciones", titulo: "Acciones", clase: "text-right" },
          ]}
          vacio="Aún no hay registros. Use la acción de creación para agregar el primero."
          fila={(u) => {
              const activo = u.activo ?? true;
              const esCuentaPropia = cuenta?.id === u.id;
              const esUltimoAdminActivo = u.rol === "admin" && activo && adminsActivos <= 1;
              const enUso = u.en_uso ?? false;
              const noEliminable = esCuentaPropia || esUltimoAdminActivo || enUso;
              const motivoNoEliminable = esCuentaPropia
                ? "No puedes eliminar tu propia cuenta"
                : esUltimoAdminActivo
                  ? "Debe permanecer al menos un administrador activo"
                  : enUso
                    ? "Tiene asignaciones o historial registrado; desactiva la cuenta en su lugar"
                    : undefined;
              const rolLabel = u.rol.charAt(0).toUpperCase() + u.rol.slice(1);
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="font-medium text-text-primary">{u.nombre}</div>
                    {u.categoria && (
                      <div className="mt-0.5 text-xs text-text-tertiary">{u.categoria}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-text-secondary">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <Badge color="gray" size="sm" className="px-2.5">
                      {rolLabel}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge color={activo ? "success" : "error"} size="sm" className="px-2.5">
                      {activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <TableActionGroup>
                      <TableIconAction
                        label="Editar usuario"
                        ariaLabel={`Editar usuario ${u.nombre}`}
                        icon={<PenToSquare size={18} aria-hidden="true" focusable="false" />}
                        onClick={() => setEditando(u)}
                      />
                      <TableIconAction
                        label="Restablecer contraseña"
                        ariaLabel={`Restablecer contraseña de ${u.nombre}`}
                        icon={<Locked3 size={18} aria-hidden="true" focusable="false" />}
                        onClick={() => setReseteando(u)}
                      />
                      <TableIconAction
                        label={activo ? "Desactivar cuenta" : "Activar cuenta"}
                        ariaLabel={
                          activo
                            ? `Desactivar cuenta de ${u.nombre}`
                            : `Activar cuenta de ${u.nombre}`
                        }
                        icon={
                          activo ? (
                            <XmarkCircle size={18} aria-hidden="true" focusable="false" />
                          ) : (
                            <CheckCircle1 size={18} aria-hidden="true" focusable="false" />
                          )
                        }
                        tone={activo ? "danger" : "success"}
                        disabled={esCuentaPropia && activo}
                        disabledReason="No puedes desactivar tu propia cuenta"
                        onClick={() => void cambiarEstadoUsuario(u)}
                      />
                      <TableIconAction
                        label="Eliminar usuario"
                        ariaLabel={`Eliminar usuario ${u.nombre}`}
                        icon={<Trash1 size={18} aria-hidden="true" focusable="false" />}
                        tone="danger"
                        disabled={noEliminable}
                        disabledReason={motivoNoEliminable}
                        onClick={() => {
                          eliminacion.clearError();
                          setEliminando(u);
                        }}
                      />
                    </TableActionGroup>
                  </TableCell>
                </TableRow>
              );
            }}
        />
      </Card>

      <Dialog
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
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
            onClose={() => setReseteando(null)}
            onSaved={() => {
              setReseteando(null);
              onUpdated();
            }}
          />
        )}
      </Dialog>

      <Dialog
        isOpen={eliminando !== null}
        isKeyboardDismissDisabled={eliminacion.pending}
        showCloseButton={!eliminacion.pending}
        onOpenChange={(open) => {
          if (!open) cerrarEliminacion();
        }}
      >
        {eliminando && (
          <DeleteUsuarioDialog
            key={eliminando.id}
            item={eliminando}
            pending={eliminacion.pending}
            error={eliminacion.error}
            onClose={cerrarEliminacion}
            onConfirm={confirmarEliminacion}
          />
        )}
      </Dialog>
    </>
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
  const [categoria, setCategoria] = useState(
    item.categoria?.trim() || getDefaultCategoryForRole(item.rol),
  );
  const [activo, setActivo] = useState(item.activo ?? true);
  const state = useSubmission();

  const handleRolChange = (value: string) => {
    const nextRol = value as Usuario["rol"];
    if (nextRol === rol) return;

    setRol(nextRol);
    setCategoria(getDefaultCategoryForRole(nextRol));
  };

  const legacyCategoria = rol === item.rol ? item.categoria?.trim() : undefined;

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
            <SelectField
              id="edit-usr-rol"
              label="Rol"
              value={rol}
              disabled={esCuentaPropia}
              onChange={handleRolChange}
              options={[
                { id: "docente", nombre: "Docente" },
                { id: "revisor", nombre: "Revisor" },
                { id: "admin", nombre: "Admin" },
              ]}
            />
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
            <SelectField
              id="edit-usr-categoria"
              label={getCategoryLabelForRole(rol)}
              value={categoria}
              onChange={setCategoria}
              options={getCategoryOptionsForRole(rol, legacyCategoria)}
              required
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
  onClose,
  onSaved,
}: {
  item: Usuario;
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
            Nueva contraseña (mínimo 12 caracteres)
          </label>
          <input
            id="reset-usr-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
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

function DeleteUsuarioDialog({
  item,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  item: Usuario;
  pending: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <>
      <DialogTitle>Eliminar usuario</DialogTitle>
      <p className="mt-2 text-sm text-text-secondary">
        Se eliminará permanentemente la cuenta de {item.nombre} ({item.email}). Esta acción no se puede deshacer.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-badge-warning-text">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" className="min-h-11" isDisabled={pending} onPress={onClose}>
          Cancelar
        </Button>
        <Button type="button" variant="danger" className="min-h-11" isDisabled={pending} onPress={() => void onConfirm()}>
          {pending ? "Eliminando…" : "Confirmar eliminación"}
        </Button>
      </div>
    </>
  );
}
