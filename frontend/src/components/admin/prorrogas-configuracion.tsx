"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/tailgrids/core/card";
import { ProrrogaDialog } from "@/components/carpetas/prorroga-dialog";
import {
  apiCrearProrrogaAdmin,
  ConfiguracionCurso,
  ProrrogaItem,
} from "@/lib/api";
import {
  formatAcademicDeadline,
  plazoVigentePorHito,
} from "@/lib/academic-dates";

export { plazoVigentePorHito };

interface ProrrogasConfiguracionProps {
  curso: number;
  semestre: number;
  hitos: ConfiguracionCurso["hitos"];
  prorrogas: ProrrogaItem[] | null;
  loading: boolean;
  error: Error | null;
  onReloadProrrogas: () => void;
  onProrrogaCreated: () => void;
}

export function ProrrogasConfiguracion({
  curso,
  semestre,
  hitos,
  prorrogas,
  loading,
  error,
  onReloadProrrogas,
  onProrrogaCreated,
}: ProrrogasConfiguracionProps) {
  const [prorrogaOpen, setProrrogaOpen] = useState(false);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardHeader className="p-0">
            <CardTitle>Prórrogas de plazo (curso y semestre)</CardTitle>
            <CardDescription>
              Amplían la fecha límite de un hito para todo el curso y semestre, incluso cuando la configuración está bloqueada.
            </CardDescription>
          </CardHeader>
        </div>
        <Button
          appearance="outline"
          className="min-h-11"
          onPress={() => setProrrogaOpen(true)}
        >
          Otorgar prórroga
        </Button>
      </div>
      {error && <RequestError error={error} onRetry={onReloadProrrogas} stale={!!prorrogas} pending={loading} />}
      {loading && !prorrogas ? (
        <ContentSkeleton layout="folders" />
      ) : error && !prorrogas ? null : !prorrogas?.length ? (
        <p className="text-sm text-text-tertiary">
          No se han registrado prórrogas para este curso y semestre.
        </p>
      ) : (
        <ul className="divide-y divide-card-border text-sm">
          {prorrogas.map((p) => (
            <li key={p.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-text-primary">
                  {p.hito_nombre}
                </span>
                <Badge
                  color={p.alcance === "carpeta" ? "warning" : "primary"}
                  size="sm"
                >
                  {p.alcance === "carpeta"
                    ? `Carpeta #${p.carpeta_id}`
                    : "Curso completo"}
                </Badge>
              </div>
              <p className="text-xs text-text-secondary">
                Plazo anterior: {formatAcademicDeadline(p.fecha_limite_anterior)}{" "}
                → Nuevo plazo:{" "}
                <span className="font-semibold text-text-primary">
                  {formatAcademicDeadline(p.fecha_limite_nueva)}
                </span>{" "}
                (Perú)
              </p>
              <p className="text-text-secondary">{p.motivo}</p>
              <p className="text-xs text-text-tertiary">
                Otorgada por {p.otorgante_nombre} ·{" "}
                {formatAcademicDeadline(p.creada_en)}
              </p>
            </li>
          ))}
        </ul>
      )}
      <ProrrogaDialog
        isOpen={prorrogaOpen}
        onOpenChange={setProrrogaOpen}
        title="Otorgar prórroga al curso y semestre"
        subtitle="La prórroga se aplicará a todas las carpetas no aprobadas del curso en este semestre."
        hitos={plazoVigentePorHito(hitos, prorrogas)}
        onSubmit={async ({ hitoId, hitoCodigo, fechaLimiteNueva, motivo }) => {
          await apiCrearProrrogaAdmin({
            hito_id: hitoId ?? undefined,
            curso_id: curso,
            semestre_id: semestre,
            hito_codigo: hitoCodigo,
            carpeta_id: null,
            fecha_limite_nueva: fechaLimiteNueva,
            motivo,
          });
          toast.success("Prórroga registrada correctamente.");
          onProrrogaCreated();
        }}
      />
    </Card>
  );
}
