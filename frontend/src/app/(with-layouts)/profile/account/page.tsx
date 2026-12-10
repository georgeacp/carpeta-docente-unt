"use client";

import { ContentSkeleton } from "@/components/common/content-skeleton";
import { Dialog, DialogTitle } from "@/components/common/dialog";
import { RequestError } from "@/components/common/request-error";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/tailgrids/core/avatar";
import { Button } from "@/components/tailgrids/core/button";
import { Card } from "@/components/tailgrids/core/card";
import { Input } from "@/components/tailgrids/core/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/tailgrids/core/input-group";
import { Label } from "@/components/tailgrids/core/label";
import {
  Select,
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/tailgrids/core/select";
import { TextArea } from "@/components/tailgrids/core/text-area";
import { TextField } from "@/components/tailgrids/core/text-field";
import { useAuth } from "@/context/auth-context";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { useSubmission } from "@/hooks/use-submission";
import { ApiError } from "@/lib/api-error";
import {
  clearProfilePreferences,
  getAvatarInitials,
  normalizeWebsiteInput,
  parseProfilePreferences,
  type ProfileAccountPreferences,
  readProfilePreferencesRaw,
  saveProfilePreferences,
  subscribeProfilePreferences,
  validateAvatarFile,
} from "@/lib/profile-preferences";
import { getCategoryLabelForRole } from "@/lib/user-categories";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FieldError, Form } from "react-aria-components";
import { toast } from "sonner";
import { COUNTRY_OPTIONS, CountryFlag } from "./country-options";
import { LogoutIcon, TrashIcon } from "./icons";

const nombresRol = {
  docente: "Docente",
  revisor: "Director de Escuela",
  admin: "Administrador",
} as const;

export default function AccountPage() {
  const { refreshUsuario, logoutAllSessions } = useAuth();
  const { data: usuario, loading, error, reload } =
    useInstitutionalQuery(["profile"], refreshUsuario, 60_000);

  const sessionsState = useSubmission();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarReaderRef = useRef<FileReader | null>(null);
  const [draftOverrides, setDraftOverrides] =
    useState<Partial<Omit<ProfileAccountPreferences, "avatarDataUrl">> | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);

  const [clearError, setClearError] = useState<string | null>(null);

  useLayoutEffect(() => {
    return () => {
      avatarReaderRef.current = null;
    };
  }, [usuario?.id]);

  const rawPrefs = useSyncExternalStore(
    subscribeProfilePreferences,
    () => readProfilePreferencesRaw(usuario?.id),
    () => null,
  );
  const savedPrefs = useMemo(() => parseProfilePreferences(rawPrefs), [rawPrefs]);

  const baseAccount = useMemo<ProfileAccountPreferences>(() => {
    if (!usuario) return savedPrefs.account;
    return {
      ...savedPrefs.account,
      nombreVisible: savedPrefs.account.nombreVisible || usuario.nombre,
    };
  }, [savedPrefs.account, usuario]);

  const effective = useMemo<ProfileAccountPreferences>(
    () => ({
      ...baseAccount,
      ...(draftOverrides ?? {}),
    }),
    [baseAccount, draftOverrides],
  );

  const isDirty = useMemo(() => {
    if (!draftOverrides) return false;
    return (
      effective.nombreVisible !== baseAccount.nombreVisible ||
      effective.telefono !== baseAccount.telefono ||
      effective.sitioWeb !== baseAccount.sitioWeb ||
      effective.direccion !== baseAccount.direccion ||
      effective.pais !== baseAccount.pais ||
      effective.biografia !== baseAccount.biografia
    );
  }, [baseAccount, draftOverrides, effective]);

  if (loading && !usuario) return <ContentSkeleton layout="profile" />;

  if (error && !usuario) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return (
        <RequestError
          error={error}
          onRetry={reload}
          pending={loading}
          allowReauthenticationOnForbidden
        />
      );
    }

    return (
      <div role="alert" className="space-y-4 text-text-primary">
        <p>No se pudo consultar el perfil. Comprueba tu conexión y vuelve a intentarlo.</p>
        <Button className="min-h-11" onPress={reload}>
          Volver a intentar
        </Button>
      </div>
    );
  }

  if (!usuario) return null;

  const updateField = <K extends keyof NonNullable<typeof draftOverrides>>(
    key: K,
    value: ProfileAccountPreferences[K],
  ) => {
    setDraftOverrides((prev) => ({ ...(prev ?? {}), [key]: value }));
  };

  const saveAvatar = (avatarDataUrl: string | null) => {
    const currentPrefs = parseProfilePreferences(readProfilePreferencesRaw(usuario.id));
    return saveProfilePreferences(usuario.id, {
      ...currentPrefs,
      account: { ...currentPrefs.account, avatarDataUrl },
    });
  };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    avatarReaderRef.current = null;

    const check = validateAvatarFile(file);
    if (!check.ok) {
      setAvatarError(check.error);
      return;
    }

    setAvatarError(null);
    const reader = new FileReader();
    avatarReaderRef.current = reader;
    reader.onload = () => {
      if (avatarReaderRef.current !== reader) return;
      avatarReaderRef.current = null;
      if (typeof reader.result !== "string") return;
      if (saveAvatar(reader.result)) {
        toast.success("Avatar actualizado en este navegador.");
      } else {
        setAvatarError("No se pudo guardar el avatar en el almacenamiento del navegador.");
      }
    };
    reader.onerror = () => {
      if (avatarReaderRef.current !== reader) return;
      avatarReaderRef.current = null;
      setAvatarError("No se pudo leer la imagen seleccionada.");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    avatarReaderRef.current = null;
    setAvatarError(null);
    if (saveAvatar(null)) {
      toast.success("Avatar restablecido a las iniciales.");
    } else {
      toast.error("No se pudo quitar el avatar del almacenamiento del navegador.");
    }
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedName = effective.nombreVisible.trim() || usuario.nombre;
    const nextAccount: ProfileAccountPreferences = {
      ...effective,
      nombreVisible: cleanedName,
      telefono: effective.telefono.trim(),
      sitioWeb: normalizeWebsiteInput(effective.sitioWeb),
      direccion: effective.direccion.trim(),
      biografia: effective.biografia.trim(),
    };
    const ok = saveProfilePreferences(usuario.id, {
      ...savedPrefs,
      account: nextAccount,
    });
    if (ok) {
      setDraftOverrides(null);
      toast.success("Cambios guardados en este navegador.");
    } else {
      toast.error("No se pudieron guardar los cambios en el almacenamiento local.");
    }
  };

  const handleCancel = () => {
    setDraftOverrides(null);
    setAvatarError(null);
  };

  const handleRevokeAll = async () => {
    await sessionsState.run(async () => {
      if (await logoutAllSessions()) {
        toast.success("Se cerraron todas las sesiones activas de tu cuenta.");
      } else {
        toast.error(
          "No se pudo confirmar el cierre de todas las sesiones. Vuelve a iniciar sesión para intentarlo.",
        );
      }
    });
  };

  const handleClearLocalData = () => {
    avatarReaderRef.current = null;
    if (!clearProfilePreferences(usuario.id)) {
      setClearError("No se pudieron limpiar los datos locales en este navegador.");
      return;
    }
    setClearError(null);
    setDraftOverrides(null);
    setAvatarError(null);
    setOpenDeleteDialog(false);
    toast.success("Se limpiaron los datos locales del perfil en este navegador.");
  };

  const institutionalFields: Array<[string, string]> = [
    ["Rol", nombresRol[usuario.rol]],
    ["Escuela", usuario.escuela || "Sin registrar"],
    [getCategoryLabelForRole(usuario.rol), usuario.categoria || "Sin registrar"],
  ];

  return (
    <section aria-label="Perfil institucional" className="space-y-6">
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}

      <Card className="bg-transparent p-5">
        <h2 className="mb-6 text-xl leading-7 font-semibold text-text-primary">
          Detalles de la cuenta
        </h2>

        <Form className="space-y-6" onSubmit={handleSave}>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar size="xxl">
              {effective.avatarDataUrl && (
                <AvatarImage src={effective.avatarDataUrl} alt={effective.nombreVisible} />
              )}
              <AvatarFallback className="bg-button-primary-background text-lg font-semibold text-button-primary-text">
                {getAvatarInitials(effective.nombreVisible)}
              </AvatarFallback>
            </Avatar>

            <div className="flex min-w-0 flex-col gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif"
                className="sr-only"
                aria-label="Seleccionar imagen de avatar"
                onChange={handleAvatarChange}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  appearance="outline"
                  size="sm"
                  className="min-h-10"
                  onPress={() => fileInputRef.current?.click()}
                >
                  Cambiar avatar
                </Button>
                <Button
                  type="button"
                  appearance="outline"
                  variant="danger"
                  size="sm"
                  className="min-h-10"
                  isDisabled={!effective.avatarDataUrl}
                  onPress={handleRemoveAvatar}
                >
                  Quitar
                </Button>
              </div>
              <p className="text-xs leading-4 text-text-tertiary">
                Acepta PNG, JPEG o GIF; tamaño máx. 2 MB. Se guarda en este navegador.
              </p>
              {avatarError && (
                <p role="alert" className="text-xs font-medium text-badge-error-text">
                  {avatarError}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-card-border bg-background-gray-primary/60 p-4">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {institutionalFields.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-medium text-text-tertiary">{label}</dt>
                  <dd className="mt-1 truncate text-sm font-medium text-text-primary">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-4 text-text-tertiary">
              Datos institucionales de consulta. Para solicitar una corrección, contacta con la
              administración de tu escuela.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <TextField
              className="w-full gap-2.5"
              value={effective.nombreVisible}
              onChange={(val) => updateField("nombreVisible", val)}
              required
            >
              <Label>Nombre completo</Label>
              <Input
                name="fullName"
                placeholder="Nombre completo"
                className="min-h-11 w-full"
              />
              <FieldError />
            </TextField>

            <div className="flex w-full flex-col gap-2.5">
              <span
                id="account-email-label"
                className="block text-sm font-medium text-input-label-text-color"
              >
                Correo institucional
              </span>
              <div
                aria-labelledby="account-email-label"
                className="flex min-h-11 items-center rounded-lg border border-card-border bg-background-gray-primary/60 px-4 py-2.5 text-sm break-all text-text-secondary"
              >
                {usuario.email}
              </div>
            </div>

            <TextField
              className="w-full gap-2.5"
              value={effective.telefono}
              onChange={(val) => updateField("telefono", val)}
            >
              <Label>Teléfono</Label>
              <Input
                name="phone"
                type="tel"
                placeholder="+51 944 000 000"
                className="min-h-11 w-full"
              />
            </TextField>

            <TextField
              className="w-full gap-2.5"
              value={effective.sitioWeb}
              onChange={(val) => updateField("sitioWeb", normalizeWebsiteInput(val))}
            >
              <Label>Sitio web</Label>
              <InputGroup className="min-h-11">
                <InputGroupAddon className="h-full border-r border-card-border text-input-placeholder-text-color">
                  https://
                </InputGroupAddon>
                <InputGroupInput
                  name="website"
                  placeholder="www.unitru.edu.pe"
                  className="pl-2"
                />
              </InputGroup>
            </TextField>

            <TextField
              className="w-full gap-2.5"
              value={effective.direccion}
              onChange={(val) => updateField("direccion", val)}
            >
              <Label>Dirección</Label>
              <Input
                name="address"
                placeholder="Av. Juan Pablo II s/n, Trujillo"
                className="min-h-11 w-full"
              />
            </TextField>

            <div>
              <Select
                name="country"
                value={effective.pais}
                onChange={(key) => {
                  if (key !== null) updateField("pais", String(key));
                }}
                className="h-full"
              >
                <SelectLabel>País</SelectLabel>
                <SelectTrigger className="min-h-11 w-full border-card-border bg-input-background">
                  <SelectValue className="flex items-center gap-2 text-title-50" />
                  <SelectIndicator />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} id={option.value} textValue={option.label}>
                      <span className="flex items-center gap-2">
                        <CountryFlag code={option.value} />
                        <span>{option.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <TextField
              className="col-span-1 w-full gap-2.5 md:col-span-2"
              value={effective.biografia}
              onChange={(val) => updateField("biografia", val)}
            >
              <Label>Biografía</Label>
              <TextArea
                name="bio"
                className="h-25 shadow-xs"
                placeholder="Docente investigador y especialista en gestión académica universitaria."
              />
            </TextField>

            <div className="col-span-1 flex flex-wrap items-center justify-end gap-3 md:col-span-2">
              <Button
                appearance="outline"
                variant="primary"
                size="lg"
                type="button"
                className="min-h-11 px-3.5 text-sm"
                isDisabled={!isDirty}
                onPress={handleCancel}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="lg"
                type="submit"
                className="min-h-11 px-3.5 text-sm"
                isDisabled={!isDirty}
              >
                Guardar cambios
              </Button>
            </div>
          </div>
        </Form>
      </Card>

      <Card className="bg-transparent p-5">
        <div className="space-y-3">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="mb-1 text-sm leading-5 font-medium text-text-primary">
                Cerrar sesión en todos los dispositivos
              </p>
              <p className="text-xs leading-4 text-text-tertiary">
                Finaliza todas las sesiones activas asociadas a tu cuenta institucional.
              </p>
            </div>

            <Button
              type="button"
              appearance="outline"
              variant="primary"
              size="lg"
              className="min-h-11 shrink-0 gap-2 px-3.5 py-2 text-sm [&>svg]:size-5"
              isDisabled={sessionsState.pending}
              onPress={() => void handleRevokeAll()}
            >
              <LogoutIcon />
              {sessionsState.pending ? "Cerrando sesiones…" : "Cerrar sesión"}
            </Button>
          </div>
          {sessionsState.error && (
            <p role="alert" className="text-sm text-badge-warning-text">
              {sessionsState.error}
            </p>
          )}
        </div>

        <hr className="my-4 border-border-secondary-alt" />

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="mb-1 text-sm leading-5 font-medium text-text-primary">
              Eliminar cuenta
            </p>
            <p className="text-xs leading-4 text-text-tertiary">
              Las cuentas institucionales con historial académico requieren gestión administrativa.
            </p>
          </div>

          <Button
            type="button"
            appearance="outline"
            variant="danger"
            size="lg"
            className="min-h-11 shrink-0 gap-2 px-3.5 text-sm [&>svg]:size-5"
            onPress={() => {
              setClearError(null);
              setOpenDeleteDialog(true);
            }}
          >
            <TrashIcon />
            Eliminar cuenta
          </Button>
        </div>
      </Card>

      <Dialog isOpen={openDeleteDialog} onOpenChange={setOpenDeleteDialog} isDismissable>
        <DialogTitle>Eliminación de cuenta institucional</DialogTitle>
        <div className="mt-3 space-y-3 text-sm leading-6 text-text-secondary">
          <p>
            Tu cuenta forma parte del registro académico de Carpeta Docente UNT y conserva trazabilidad
            de carpetas, entregas y revisiones. Por normativa institucional no puede eliminarse
            directamente desde este panel.
          </p>
          <p>
            Si necesitas desactivar el acceso, comunícate con Administración Académica. También puedes
            limpiar únicamente los datos personales y preferencias guardadas en este navegador.
          </p>
        </div>
        {clearError && (
          <p role="alert" className="mt-3 text-sm text-badge-error-text">
            {clearError}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            appearance="outline"
            variant="danger"
            className="min-h-11"
            onPress={handleClearLocalData}
          >
            Limpiar datos locales
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-11"
            onPress={() => setOpenDeleteDialog(false)}
          >
            Entendido
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
