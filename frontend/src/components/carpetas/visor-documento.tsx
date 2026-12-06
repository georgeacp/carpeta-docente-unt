"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download1, ExpandSquare4, Eye, RefreshCircle1Clockwise } from "@tailgrids/icons";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import { Backdrop } from "@/components/tailgrids/core/overlay";
import { Spinner } from "@/components/tailgrids/core/spinner";
import {
  apiDescargarDocumento,
  apiDescargarFormato,
  apiObtenerVistaDocumento,
  apiObtenerVistaFormato,
  tipoVistaPrevia,
} from "@/lib/api";
import { cn } from "@/utils/cn";

export type OrigenDocumento =
  | { tipo: "documento"; id: number }
  | { tipo: "formato"; id: number };

export interface VisorDocumentoInlineProps {
  nombre: string;
  origen: OrigenDocumento;
  revision?: string | null;
  archivoVacio?: boolean;
  onDescargar: () => Promise<void> | void;
  onAmpliar?: () => void;
  altura?: "inline" | "modal";
}

const DEFAULT_LOAD_ERROR = "__DEFAULT_LOAD_ERROR__";

export function VisorDocumentoInline({
  nombre,
  origen,
  revision,
  archivoVacio = false,
  onDescargar,
  onAmpliar,
  altura = "inline",
}: VisorDocumentoInlineProps) {
  const [retryCount, setRetryCount] = useState(0);
  const [descargando, setDescargando] = useState(false);
  const [vistaState, setVistaState] = useState<{
    key: string;
    objectUrl: string | null;
    error: string | null;
  }>({ key: "", objectUrl: null, error: null });

  const origenTipo = origen.tipo;
  const origenId = origen.id;
  const esVacio = Boolean(archivoVacio);
  const tipo = tipoVistaPrevia(nombre);
  const puedePrevisualizar = !esVacio && tipo !== null;
  const requestKey = `${origenTipo}:${origenId}:${esVacio}:${tipo ?? "none"}:${retryCount}:${revision ?? ""}`;

  useEffect(() => {
    if (!puedePrevisualizar) {
      return;
    }

    const controller = new AbortController();
    let activeUrl: string | null = null;
    let cancelled = false;
    const key = requestKey;

    const cargar =
      origenTipo === "documento"
        ? apiObtenerVistaDocumento(origenId, controller.signal)
        : apiObtenerVistaFormato(origenId, controller.signal);

    cargar
      .then(({ url }) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeUrl = url;
        setVistaState({ key, objectUrl: url, error: null });
      })
      .catch((err) => {
        if (cancelled || controller.signal.aborted) return;
        const message =
          err instanceof Error && err.message ? err.message : DEFAULT_LOAD_ERROR;
        setVistaState({ key, objectUrl: null, error: message });
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
      setVistaState((prev) =>
        prev.key === key ? { key: "", objectUrl: null, error: null } : prev,
      );
    };
  }, [origenTipo, origenId, puedePrevisualizar, requestKey]);

  const loading = puedePrevisualizar && vistaState.key !== requestKey;
  const activeObjectUrl =
    puedePrevisualizar && vistaState.key === requestKey ? vistaState.objectUrl : null;
  const rawError =
    puedePrevisualizar && vistaState.key === requestKey ? vistaState.error : null;
  const errorText =
    rawError === DEFAULT_LOAD_ERROR ? "No se pudo cargar la vista previa del archivo." : rawError;

  const ejecutarDescarga = async () => {
    setDescargando(true);
    try {
      await onDescargar();
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "No se pudo descargar el documento.",
      );
    } finally {
      setDescargando(false);
    }
  };

  const abrirEnPestana = () => {
    if (!activeObjectUrl) return;
    window.open(activeObjectUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-3 rounded-xl border border-card-border bg-card-surface-area p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-2.5">
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-text-secondary">
          {nombre}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {puedePrevisualizar && activeObjectUrl && (
            <Button
              size="xs"
              variant="ghost"
              appearance="outline"
              className="min-h-11"
              onPress={abrirEnPestana}
            >
              Abrir en pestaña
            </Button>
          )}
          {onAmpliar && puedePrevisualizar && (
            <Button
              size="xs"
              variant="ghost"
              appearance="outline"
              className="min-h-11"
              onPress={onAmpliar}
            >
              <ExpandSquare4 size={16} aria-hidden="true" focusable="false" />
              Ampliar
            </Button>
          )}
          <Button
            size="xs"
            variant="ghost"
            appearance="outline"
            className="min-h-11"
            isDisabled={descargando}
            onPress={ejecutarDescarga}
            aria-label={`Descargar ${nombre}`}
          >
            <Download1 size={16} aria-hidden="true" focusable="false" />
            {descargando ? "Descargando…" : "Descargar"}
          </Button>
        </div>
      </div>

      {esVacio ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-badge-warning-background p-4 text-sm text-badge-warning-text"
        >
          <p className="min-w-0 flex-1">Este archivo está en blanco (0 B). Puedes descargarlo como referencia o reemplazarlo desde Administración.</p>
        </div>
      ) : tipo === null ? (
        <div className="rounded-lg bg-background-gray-primary p-4 text-sm text-text-secondary">
          <p>Este formato no admite vista previa integrada. Usa Descargar para abrirlo en tu equipo.</p>
        </div>
      ) : loading ? (
        <div
          role="status"
          className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg bg-background-gray-primary p-6 text-sm text-text-secondary"
        >
          <Spinner size="md" />
          <span>Cargando vista previa…</span>
        </div>
      ) : errorText ? (
        <div
          role="alert"
          className="space-y-3 rounded-lg bg-badge-warning-background p-4 text-sm text-badge-warning-text"
        >
          <p>{errorText}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="xs"
              appearance="outline"
              className="min-h-11"
              onPress={() => setRetryCount((c) => c + 1)}
            >
              <RefreshCircle1Clockwise size={16} aria-hidden="true" focusable="false" />
              Reintentar
            </Button>
          </div>
        </div>
      ) : activeObjectUrl && tipo === "pdf" ? (
        <iframe
          src={activeObjectUrl}
          title={`Vista previa de ${nombre}`}
          className={cn(
            "w-full rounded-lg border border-card-border bg-white",
            altura === "modal" ? "h-[72vh]" : "h-[460px]",
          )}
        />
      ) : activeObjectUrl && tipo === "image" ? (
        <div className="flex justify-center overflow-auto rounded-lg border border-card-border bg-background-gray-primary p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeObjectUrl}
            alt={nombre}
            className={cn(
              "w-auto object-contain",
              altura === "modal" ? "max-h-[72vh]" : "max-h-[460px]",
            )}
          />
        </div>
      ) : null}
    </div>
  );
}

export interface VisorDocumentoModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  nombre: string;
  origen: OrigenDocumento;
  revision?: string | null;
  archivoVacio?: boolean;
  onDescargar: () => Promise<void> | void;
}

export function VisorDocumentoModal({
  isOpen,
  onOpenChange,
  nombre,
  origen,
  revision,
  archivoVacio = false,
  onDescargar,
}: VisorDocumentoModalProps) {
  return (
    <Backdrop isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
      <Dialog className="max-w-5xl max-h-[92vh] overflow-y-auto border-card-border bg-card-background p-4 shadow-xl sm:p-6">
        <DialogTitle className="mb-4 break-words pr-8 text-text-primary">
          {nombre}
        </DialogTitle>
        <VisorDocumentoInline
          nombre={nombre}
          origen={origen}
          revision={revision}
          archivoVacio={archivoVacio}
          onDescargar={onDescargar}
          altura="modal"
        />
      </Dialog>
    </Backdrop>
  );
}

export interface AccionesDocumentoProps {
  nombre: string;
  origen: OrigenDocumento;
  revision?: string | null;
  archivoVacio?: boolean;
  previsualizable?: boolean;
  compact?: boolean;
  onDescargar?: () => Promise<void> | void;
}

export function AccionesDocumento({
  nombre,
  origen,
  revision,
  archivoVacio = false,
  previsualizable,
  compact = false,
  onDescargar,
}: AccionesDocumentoProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [descargando, setDescargando] = useState(false);

  const puedeVer =
    previsualizable ?? (tipoVistaPrevia(nombre) !== null && !archivoVacio);

  const ejecutarDescarga = async () => {
    setDescargando(true);
    try {
      if (onDescargar) {
        await onDescargar();
      } else if (origen.tipo === "documento") {
        await apiDescargarDocumento(origen.id, nombre);
      } else {
        await apiDescargarFormato(origen.id, nombre);
      }
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : "No se pudo descargar el documento.",
      );
    } finally {
      setDescargando(false);
    }
  };

  return (
    <>
      {compact ? (
        <TableActionGroup>
          {puedeVer && (
            <TableIconAction
              label="Ver vista previa"
              ariaLabel={`Ver ${nombre}`}
              icon={<Eye size={18} aria-hidden="true" focusable="false" />}
              onClick={() => setModalOpen(true)}
            />
          )}
          <TableIconAction
            label={descargando ? "Descargando…" : "Descargar"}
            ariaLabel={`Descargar ${nombre}`}
            icon={<Download1 size={18} aria-hidden="true" focusable="false" />}
            disabled={descargando}
            onClick={() => void ejecutarDescarga()}
          />
        </TableActionGroup>
      ) : (
        <div className="inline-flex flex-wrap items-center justify-end gap-2">
          {puedeVer && (
            <Button
              size="xs"
              variant="ghost"
              appearance="outline"
              className="min-h-11"
              onPress={() => setModalOpen(true)}
              aria-label={`Ver ${nombre}`}
            >
              <Eye size={16} aria-hidden="true" focusable="false" />
              Ver
            </Button>
          )}
          <Button
            size="xs"
            variant="ghost"
            appearance="outline"
            className="min-h-11"
            isDisabled={descargando}
            onPress={ejecutarDescarga}
            aria-label={`Descargar ${nombre}`}
          >
            <Download1 size={16} aria-hidden="true" focusable="false" />
            {descargando ? "Descargando…" : "Descargar"}
          </Button>
        </div>
      )}

      {puedeVer && (
        <VisorDocumentoModal
          isOpen={modalOpen}
          onOpenChange={setModalOpen}
          nombre={nombre}
          origen={origen}
          revision={revision}
          archivoVacio={archivoVacio}
          onDescargar={ejecutarDescarga}
        />
      )}
    </>
  );
}
