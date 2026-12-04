"use client";

import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { ApiError } from "@/lib/api-error";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/context/i18n-context";
import { Button } from "@/components/tailgrids/core/button";

export default function AccountPage() {
  const { refreshUsuario, logout } = useAuth();
  const { t } = useI18n();
  const { data: usuario, loading, error, reload } =
    useInstitutionalQuery(["profile"], refreshUsuario, 60_000);

  if (loading && !usuario) return <ContentSkeleton layout="form" />;

  if (error && !usuario) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return <RequestError error={error} onRetry={reload} pending={loading} allowReauthenticationOnForbidden />;
    }

    return <div role="alert" className="space-y-4 text-text-primary">
      <p>{t("profile.loadError")}</p>
      <Button className="min-h-11" onPress={reload}>{t("common.retry")}</Button>
    </div>;
  }

  if (!usuario) return null;

  const fields: Array<[string, string | undefined]> = [
    ["profile.institutionalFullName", usuario.nombre],
    ["profile.institutionalEmail", usuario.email],
    ["profile.institutionalRole", t(`profile.role.${usuario.rol}`)],
    ["profile.school", usuario.escuela],
    ["profile.category", usuario.categoria],
  ];

  return <section aria-label={t("profile.institutionalTitle")} className="max-w-3xl space-y-6">
    {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}
    <p className="text-sm leading-6 text-text-secondary">{t("profile.readOnly")}</p>
    <dl className="divide-y divide-card-border rounded-xl border border-card-border bg-card-background px-5">
      {fields.map(([label, value]) => <div key={label} className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-5">
        <dt className="text-sm text-text-secondary">{t(label)}</dt>
        <dd className="min-w-0 break-words font-medium text-text-primary sm:col-span-2">{value || t("profile.notRecorded")}</dd>
      </div>)}
    </dl>
    <Button className="min-h-11" appearance="outline" onPress={logout}>{t("profile.signOutHere")}</Button>
  </section>;
}
