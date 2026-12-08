"use client";

import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { ApiError } from "@/lib/api-error";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/tailgrids/core/button";

const nombresRol = {
  docente: "Docente",
  revisor: "Director de Escuela",
  admin: "Administrador",
};

export default function AccountPage() {
  const { refreshUsuario, logout } = useAuth();
  const { data: usuario, loading, error, reload } =
    useInstitutionalQuery(["profile"], refreshUsuario, 60_000);

  if (loading && !usuario) return <ContentSkeleton layout="profile" />;

  if (error && !usuario) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return <RequestError error={error} onRetry={reload} pending={loading} allowReauthenticationOnForbidden />;
    }

    return <div role="alert" className="space-y-4 text-text-primary">
      <p>No se pudo consultar el perfil. Comprueba tu conexión y vuelve a intentarlo.</p>
      <Button className="min-h-11" onPress={reload}>Volver a intentar</Button>
    </div>;
  }

  if (!usuario) return null;

  const fields: Array<[string, string | undefined]> = [
    ["Nombre completo", usuario.nombre],
    ["Correo institucional", usuario.email],
    ["Rol", nombresRol[usuario.rol]],
    ["Escuela", usuario.escuela],
    ["Categoría", usuario.categoria],
  ];

  return <section aria-label="Perfil institucional" className="max-w-3xl space-y-6">
    {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}
    <p className="text-sm leading-6 text-text-secondary">Datos institucionales de consulta. Para solicitar una corrección, contacta con la administración de tu escuela.</p>
    <dl className="divide-y divide-card-border rounded-xl border border-card-border bg-card-background px-5">
      {fields.map(([label, value]) => <div key={label} className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-5">
        <dt className="text-sm text-text-secondary">{label}</dt>
        <dd className="min-w-0 break-words font-medium text-text-primary sm:col-span-2">{value || "Sin registrar"}</dd>
      </div>)}
    </dl>
    <Button className="min-h-11" appearance="outline" onPress={logout}>Cerrar sesión en este navegador</Button>
  </section>;
}
