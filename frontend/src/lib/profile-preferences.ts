export const PROFILE_PREFS_EVENT = "unt-profile-prefs-updated";
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_AVATAR_MIME_TYPES = ["image/png", "image/jpeg", "image/gif"] as const;

const HONORIFIC_PREFIX_RE = /^(dr|dra|mg|mag|msc|ing|lic|prof|sr|sra|srta)\.?$/i;

export interface ProfileAccountPreferences {
  nombreVisible: string;
  telefono: string;
  sitioWeb: string;
  direccion: string;
  pais: string;
  biografia: string;
  avatarDataUrl: string | null;
}

export interface ProfileNotificationPreferences {
  observacionesDocumentales: boolean;
  entregasYDictamenes: boolean;
  recordatoriosPlazos: boolean;
  avisosCorreo: boolean;
  alertasSeguridad: boolean;
}

export interface ProfilePreferences {
  account: ProfileAccountPreferences;
  notifications: ProfileNotificationPreferences;
}

export const DEFAULT_ACCOUNT_PREFERENCES: ProfileAccountPreferences = {
  nombreVisible: "",
  telefono: "",
  sitioWeb: "",
  direccion: "",
  pais: "pe",
  biografia: "",
  avatarDataUrl: null,
};

export const DEFAULT_NOTIFICATION_PREFERENCES: ProfileNotificationPreferences = {
  observacionesDocumentales: true,
  entregasYDictamenes: true,
  recordatoriosPlazos: true,
  avisosCorreo: false,
  alertasSeguridad: true,
};

export function createDefaultProfilePreferences(): ProfilePreferences {
  return {
    account: { ...DEFAULT_ACCOUNT_PREFERENCES },
    notifications: { ...DEFAULT_NOTIFICATION_PREFERENCES },
  };
}

export function profilePrefsKey(userId: number): string {
  return `unt_profile_prefs_v1:${userId}`;
}

export function validateAvatarFile(file: {
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const mime = file.type.trim().toLowerCase();
  if (!(ALLOWED_AVATAR_MIME_TYPES as readonly string[]).includes(mime)) {
    return {
      ok: false,
      error: "Formato no compatible. Selecciona una imagen PNG, JPEG o GIF.",
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: "El archivo seleccionado está vacío.",
    };
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return {
      ok: false,
      error: "La imagen supera el tamaño máximo permitido de 2 MB.",
    };
  }
  return { ok: true };
}

export function normalizeWebsiteInput(value: string): string {
  const trimmed = value.trim();
  return trimmed.replace(/^https?:\/\//i, "");
}

export function getAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  const meaningful = parts.filter(
    (part) => !HONORIFIC_PREFIX_RE.test(part) && !part.endsWith("."),
  );
  const tokens = meaningful.length > 0 ? meaningful : parts;
  if (tokens.length === 1) {
    return tokens[0].charAt(0).toLocaleUpperCase("es") || "U";
  }
  const first = tokens[0].charAt(0).toLocaleUpperCase("es");
  const second = tokens[1].charAt(0).toLocaleUpperCase("es");
  return `${first}${second}` || "U";
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function parseProfilePreferences(raw: string | null): ProfilePreferences {
  const defaults = createDefaultProfilePreferences();
  if (!raw) return defaults;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return defaults;

    const record = parsed as Record<string, unknown>;
    const rawAccount =
      record.account && typeof record.account === "object"
        ? (record.account as Record<string, unknown>)
        : {};
    const rawNotifications =
      record.notifications && typeof record.notifications === "object"
        ? (record.notifications as Record<string, unknown>)
        : {};

    const avatar =
      typeof rawAccount.avatarDataUrl === "string" && rawAccount.avatarDataUrl.startsWith("data:image/")
        ? rawAccount.avatarDataUrl
        : null;

    return {
      account: {
        nombreVisible: asString(rawAccount.nombreVisible, defaults.account.nombreVisible),
        telefono: asString(rawAccount.telefono, defaults.account.telefono),
        sitioWeb: normalizeWebsiteInput(asString(rawAccount.sitioWeb, defaults.account.sitioWeb)),
        direccion: asString(rawAccount.direccion, defaults.account.direccion),
        pais: asString(rawAccount.pais, defaults.account.pais) || defaults.account.pais,
        biografia: asString(rawAccount.biografia, defaults.account.biografia),
        avatarDataUrl: avatar,
      },
      notifications: {
        observacionesDocumentales: asBoolean(
          rawNotifications.observacionesDocumentales,
          defaults.notifications.observacionesDocumentales,
        ),
        entregasYDictamenes: asBoolean(
          rawNotifications.entregasYDictamenes,
          defaults.notifications.entregasYDictamenes,
        ),
        recordatoriosPlazos: asBoolean(
          rawNotifications.recordatoriosPlazos,
          defaults.notifications.recordatoriosPlazos,
        ),
        avisosCorreo: asBoolean(
          rawNotifications.avisosCorreo,
          defaults.notifications.avisosCorreo,
        ),
        alertasSeguridad: asBoolean(
          rawNotifications.alertasSeguridad,
          defaults.notifications.alertasSeguridad,
        ),
      },
    };
  } catch {
    return defaults;
  }
}

export function readProfilePreferencesRaw(userId: number | null | undefined): string | null {
  if (typeof window === "undefined" || typeof userId !== "number") return null;
  try {
    return window.localStorage.getItem(profilePrefsKey(userId));
  } catch {
    return null;
  }
}

export function saveProfilePreferences(userId: number, prefs: ProfilePreferences): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(profilePrefsKey(userId), JSON.stringify(prefs));
    window.dispatchEvent(new Event(PROFILE_PREFS_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function clearProfilePreferences(userId: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(profilePrefsKey(userId));
    window.dispatchEvent(new Event(PROFILE_PREFS_EVENT));
  } catch {
    // Ignore storage removal errors in restricted environments.
  }
}

export function subscribeProfilePreferences(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("unt_profile_prefs_v1:")) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PROFILE_PREFS_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PROFILE_PREFS_EVENT, handleCustom);
  };
}
