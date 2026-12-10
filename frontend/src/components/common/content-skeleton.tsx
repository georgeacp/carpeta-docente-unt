"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { cn } from "@/utils/cn";

export type ContentSkeletonLayout =
  | "table"
  | "items-table"
  | "table-plain"
  | "review-table"
  | "summary"
  | "form"
  | "folders"
  | "detail"
  | "detail-panel"
  | "review-detail"
  | "profile"
  | "config"
  | "config-milestones"
  | "report-filters"
  | "report-result"
  | "list";

const shape = "rounded-md bg-card-border motion-reduce:animate-none";
const cardClass =
  "rounded-xl border-[0.5px] border-card-border bg-card-background";

function Block({ className }: { className?: string }) {
  return <Skeleton className={cn(shape, className)} />;
}

function TableHeaderBar() {
  return <div className="mb-1 h-9 rounded-sm bg-background-gray-secondary_alt" />;
}

function FolderDetailHeader({ wideTitle = false }: { wideTitle?: boolean }) {
  return (
    <div className="space-y-4 border-b border-card-border pb-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Block
          className={
            wideTitle ? "h-7 w-72 sm:h-8 sm:w-96" : "h-7 w-64 sm:h-8 sm:w-80"
          }
        />
        <div className="flex items-center gap-2">
          <Block className="h-3.5 w-16" />
          <Block className="h-3.5 w-24" />
          <Block className="h-3.5 w-14" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Block className="h-6 w-16 rounded-full" />
          <Block className="h-6 w-36 rounded-full" />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-56 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <Block className="h-3 w-32" />
              <Block className="h-3 w-16" />
            </div>
            <Block className="h-2 w-full rounded-full" />
          </div>
          <Block className="h-9 w-28 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

function DetailTabs({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {widths.map((width, index) => (
        <Block key={index} className={cn("h-10 rounded-lg", width)} />
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-5">
      <FolderDetailHeader />
      <DetailTabs widths={["w-32", "w-24", "w-32", "w-24"]} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className={cn(cardClass, "overflow-hidden")}>
            <div className="space-y-2 border-b border-card-border bg-background-gray-primary px-4 py-3.5">
              <Block className="h-4 w-40" />
              <Block className="h-3 w-52 max-w-full" />
            </div>

            <div className="flex flex-wrap gap-1.5 border-b border-card-border px-4 py-2.5">
              {["w-20", "w-24", "w-24", "w-24"].map((width, idx) => (
                <Block key={idx} className={cn("h-10 rounded-lg", width)} />
              ))}
            </div>

            <div className="max-h-64 divide-y divide-card-border overflow-hidden lg:max-h-none">
              {[0, 1, 2, 3, 4].map((item) => (
                <div key={item} className="space-y-2 px-4 py-3.5">
                  <Block className="h-4 w-4/5" />
                  <div className="flex items-center gap-1.5">
                    <Block className="h-5 w-16 rounded-full" />
                    <Block className="h-5 w-9 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className={cn(cardClass, "space-y-5 p-5")}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-4">
              <Block className="h-4 w-36" />
              <Block className="h-6 w-20 rounded-full" />
            </div>

            <div className="space-y-2">
              <Block className="h-6 w-60 max-w-full" />
              <Block className="h-4 w-3/4" />
            </div>

            <div className="space-y-3 rounded-xl border border-card-border bg-background-gray-primary p-4">
              <div className="space-y-1.5">
                <Block className="h-4 w-40" />
                <Block className="h-3 w-3/4" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Block className="h-4 w-56 max-w-full" />
                    <Block className="h-5 w-12 rounded-full" />
                  </div>
                  <Block className="h-3 w-48 max-w-full" />
                </div>
                <Block className="h-9 w-28 rounded-lg" />
              </div>
            </div>

            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-card-border bg-background-gray-primary p-6">
              <Block className="h-5 w-44" />
              <Block className="h-3 w-72 max-w-full" />
              <Block className="mt-1.5 h-11 w-48 rounded-lg" />
            </div>

            <div className="space-y-3">
              <Block className="h-4 w-44" />
              <TableHeaderBar />
              <div className="divide-y divide-card-border">
                {[0, 1].map((row) => (
                  <div
                    key={row}
                    className="grid grid-cols-2 items-center gap-4 px-2 py-3 sm:grid-cols-5"
                  >
                    <Block className="h-5 w-20 rounded-full" />
                    <Block className="h-4 w-4/5" />
                    <Block className="hidden h-4 w-14 sm:block" />
                    <Block className="hidden h-4 w-28 sm:block" />
                    <Block className="ml-auto hidden h-8 w-16 rounded-lg sm:block" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailPanelSkeleton() {
  return (
    <div className="space-y-5">
      <FolderDetailHeader />
      <DetailTabs widths={["w-32", "w-24", "w-32", "w-24"]} />
      <div className={cn(cardClass, "space-y-4 p-5")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Block className="h-5 w-44" />
          <Block className="h-6 w-24 rounded-full" />
        </div>
        <div className="divide-y divide-card-border">
          {[0, 1, 2].map((row) => (
            <div key={row} className="space-y-2 py-4">
              <Block className="h-4 w-56 max-w-full" />
              <Block className="h-3.5 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReviewDetailSkeleton() {
  return (
    <div className="space-y-5">
      <FolderDetailHeader wideTitle />
      <div className="flex flex-wrap gap-3">
        <Block className="h-10 w-40 rounded-lg" />
        <Block className="h-10 w-44 rounded-lg" />
      </div>

      <div className={cn(cardClass, "space-y-5 p-5")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Block className="h-5 w-40" />
          <div className="flex flex-wrap items-center gap-2">
            <Block className="h-10 w-32 rounded-lg" />
            <Block className="h-6 w-24 rounded-full" />
          </div>
        </div>

        <Block className="h-3.5 w-60 max-w-full" />

        <div className="space-y-3 border-t border-card-border pt-4">
          <Block className="h-4 w-72 max-w-full" />
          <Block className="h-3.5 w-64 max-w-full" />
          <div className="flex flex-wrap gap-3">
            <Block className="h-11 w-40 rounded-lg" />
            <Block className="h-11 w-56 rounded-lg" />
          </div>
        </div>

        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-1.5">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="space-y-1.5 rounded-lg border border-card-border px-4 py-3"
              >
                <Block className="h-4 w-4/5" />
                <Block className="h-3 w-24" />
              </div>
            ))}
          </div>

          <div className="min-w-0 space-y-4 border-t border-card-border py-4">
            <div className="space-y-2">
              <Block className="h-4 w-52 max-w-full" />
              <Block className="h-3 w-44 max-w-full" />
              <Block className="h-5 w-24 rounded-full" />
            </div>
            <div className="h-52 w-full rounded-lg border border-card-border bg-background-gray-primary" />
            <Block className="h-20 w-full rounded-lg" />
            <div className="flex flex-wrap gap-2">
              <Block className="h-11 w-36 rounded-lg" />
              <Block className="h-11 w-40 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FoldersSkeleton() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 py-1">
        <Block className="size-4 rounded-sm" />
        <Block className="size-2 rounded-full" />
        <Block className="h-4 w-24" />
        <Block className="h-5 w-7 rounded-full" />
      </div>
      <div className="space-y-2.5">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="rounded-xl border border-card-border bg-card-surface-area px-4 py-3.5"
          >
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(12rem,1.1fr)_9.5rem_11.5rem] lg:items-center lg:gap-4">
              <div className="min-w-0 space-y-2">
                <Block className="h-3.5 w-44 max-w-full" />
                <Block className="h-4 w-3/4 max-w-xs" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Block className="h-3 w-28" />
                  <Block className="h-3 w-8" />
                </div>
                <Block className="h-1.5 w-full rounded-full" />
                <Block className="h-3 w-40 max-w-full" />
              </div>

              <div>
                <Block className="h-6 w-28 rounded-full" />
              </div>

              <div className="lg:flex lg:justify-end">
                <Block className="h-11 w-full rounded-lg sm:h-10 lg:w-44" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewTableSkeleton() {
  return (
    <div>
      <TableHeaderBar />
      <div className="divide-y divide-card-border">
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="grid grid-cols-2 items-center gap-4 px-2 py-4 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1fr)_5.5rem]"
          >
            <div className="space-y-2">
              <Block className="h-4 w-4/5" />
              <Block className="h-3 w-3/5" />
            </div>
            <div className="hidden space-y-2 sm:block">
              <Block className="h-4 w-3/4" />
              <Block className="h-3 w-4/5" />
            </div>
            <div className="hidden space-y-2 lg:block">
              <div className="flex items-center justify-between gap-3">
                <Block className="h-3 w-12" />
                <Block className="h-3 w-10" />
              </div>
              <Block className="h-2 w-full rounded-full" />
              <Block className="h-3 w-3/4" />
            </div>
            <div className="hidden space-y-2 lg:block">
              <Block className="h-5 w-24 rounded-full" />
              <Block className="h-3 w-4/5" />
              <Block className="h-3 w-2/3" />
            </div>
            <Block className="ml-auto h-8 w-18 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminTableSkeleton() {
  return (
    <div className={cn(cardClass, "p-5")}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Block className="h-5 w-44" />
        <Block className="h-10 w-36 rounded-lg" />
      </div>
      <TableHeaderBar />
      <div className="divide-y divide-card-border">
        {[0, 1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="grid grid-cols-[minmax(0,1.5fr)_auto] items-center gap-4 px-2 py-3.5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_6rem_6rem_auto]"
          >
            <div className="space-y-1.5">
              <Block className="h-4 w-3/4" />
              <Block className="h-3 w-1/2" />
            </div>
            <Block className="hidden h-3.5 w-4/5 sm:block" />
            <Block className="hidden h-6 w-16 rounded-full sm:block" />
            <Block className="hidden h-6 w-16 rounded-full sm:block" />
            <div className="ml-auto flex items-center gap-1.5">
              <Block className="size-8 rounded-lg" />
              <Block className="size-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ItemsTableSkeleton() {
  return (
    <div className={cn(cardClass, "p-3 sm:p-5")}>
      <TableHeaderBar />
      <div className="divide-y divide-card-border">
        {[0, 1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 px-2 py-4 lg:grid-cols-[3rem_minmax(0,2fr)_6.5rem_7.5rem_auto] lg:items-center"
          >
            <Block className="hidden h-4 w-6 lg:block" />
            <div className="space-y-1.5">
              <Block className="h-4 w-3/4" />
              <Block className="h-3.5 w-full max-w-md" />
              <Block className="h-3 w-36 lg:hidden" />
            </div>
            <Block className="hidden h-6 w-20 rounded-full lg:block" />
            <Block className="hidden h-3.5 w-24 lg:block" />
            <div className="ml-auto flex items-center gap-1.5">
              <Block className="size-8 rounded-lg" />
              <Block className="size-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlainTableSkeleton({
  rows = 4,
  padding = "p-3 sm:p-5",
}: {
  rows?: number;
  padding?: string;
}) {
  return (
    <div className={cn(cardClass, padding)}>
      <TableHeaderBar />
      <div className="divide-y divide-card-border">
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-2 py-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto]"
          >
            <Block className="h-4 w-4/5" />
            <Block className="hidden h-3.5 w-3/4 sm:block" />
            <div className="ml-auto flex items-center gap-1.5">
              <Block className="size-8 rounded-lg" />
              <Block className="size-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div className="space-y-3">
      <div className={cn(cardClass, "grid min-w-0 divide-y divide-card-border xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:divide-x xl:divide-y-0")}>
        <div className="min-w-0 space-y-4 p-5">
          <Block className="h-6 w-36" />
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative size-36 shrink-0">
              <Block className="size-full rounded-full" />
              <div className="absolute inset-4 grid place-items-center rounded-full bg-card-background">
                <Block className="h-7 w-9" />
              </div>
            </div>
            <div className="w-full min-w-0 space-y-2.5">
              {["w-28", "w-24", "w-20", "w-16"].map((ancho) => (
                <div key={ancho} className="flex h-5 items-center gap-2">
                  <Block className="size-2.5 shrink-0 rounded-full" />
                  <Block className={cn("h-3", ancho)} />
                  <Block className="ml-auto h-3 w-4 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="min-w-0 p-5">
          <Block className="h-6 w-32" />
          <Block className="mt-2 h-3.5 w-2/3" />
          <div className="mt-4 space-y-3.5">
            {["w-1/2", "w-2/3", "w-2/5", "w-1/3"].map((ancho) => (
              <div key={ancho} className="space-y-1.5">
                <div className="flex h-5 items-center justify-between gap-3">
                  <Block className={cn("h-3.5", ancho)} />
                  <Block className="h-3.5 w-8" />
                </div>
                <div className="h-2 rounded-full bg-background-gray-tertiary" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className={cn(cardClass, "min-w-0 p-5")}>
          <Block className="h-6 w-32" />
          <Block className="mt-2 h-8 w-32" />
          <div className="mt-5 ml-7 flex h-40 flex-col justify-between">
            {[0, 1, 2, 3, 4].map((linea) => (
              <div key={linea} className="relative border-t border-dashed border-card-border">
                <Block className="absolute top-0 right-full mr-2 h-2.5 w-3 -translate-y-1/2" />
              </div>
            ))}
          </div>
          <div className="mt-2 ml-7 flex justify-between">
            {[0, 1, 2, 3, 4].map((mes) => <Block key={mes} className="h-3 w-6" />)}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((total) => (
            <div key={total} className={cn(cardClass, "min-w-0 p-3.5 sm:p-4")}>
              <div className="flex items-center justify-between gap-2 border-b border-dashed border-card-border pb-2.5">
                <Block className="h-3.5 w-16" />
                <Block className="size-7 shrink-0 rounded-lg" />
              </div>
              <div className="mt-3.5 flex h-8 items-center justify-between gap-2">
                <Block className="h-6 w-8 shrink-0" />
                <Block className="h-4 w-16" />
              </div>
              <Block className="mt-1 h-3 w-4/5" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {[0, 1].map((grafico) => (
          <div key={grafico} className={cn(cardClass, "min-w-0 p-5")}>
            <Block className="h-6 w-3/4" />
            <div className="mt-2 flex items-center gap-3">
              <Block className="h-3 w-24" />
              <Block className="h-3 w-20" />
            </div>
            <div className="mt-2 divide-y divide-card-border">
              {["w-2/5", "w-3/5", "w-1/2"].map((ancho) => (
                <div key={ancho} className="space-y-2 py-3">
                  <Block className={cn("h-3.5", ancho)} />
                  <div className="h-2 rounded-full bg-background-gray-tertiary" />
                  <div className="h-2 rounded-full bg-background-gray-tertiary" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className={cn(cardClass, "space-y-4 p-5")}>
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="space-y-2">
          <Block className="h-3.5 w-28" />
          <Block className="h-11 w-full rounded-lg" />
        </div>
      ))}
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Block className="h-11 w-full rounded-lg sm:w-28" />
        <Block className="h-11 w-full rounded-lg sm:w-44" />
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <div className={cn(cardClass, "space-y-6 p-5")}>
        <Block className="h-6 w-44" />

        <div className="flex items-center gap-4">
          <Block className="size-16 shrink-0 rounded-full" />
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Block className="h-9 w-32 rounded-lg" />
              <Block className="h-9 w-20 rounded-lg" />
            </div>
            <Block className="h-3 w-64 max-w-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-lg border border-card-border p-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-1.5">
              <Block className="h-3 w-20" />
              <Block className="h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[0, 1, 2, 3, 4, 5].map((field) => (
            <div key={field} className="space-y-2">
              <Block className="h-3.5 w-28" />
              <Block className="h-11 w-full rounded-lg" />
            </div>
          ))}
          <div className="space-y-2 md:col-span-2">
            <Block className="h-3.5 w-20" />
            <Block className="h-24 w-full rounded-lg" />
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Block className="h-11 w-24 rounded-lg" />
          <Block className="h-11 w-36 rounded-lg" />
        </div>
      </div>

      <div className={cn(cardClass, "space-y-4 p-5")}>
        {[0, 1].map((row) => (
          <div key={row} className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <Block className="h-4 w-48" />
              <Block className="h-3 w-72 max-w-full" />
            </div>
            <Block className="h-11 w-36 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfigMilestonesSkeleton() {
  return (
    <div className="space-y-5">
      <Block className="h-4 w-80 max-w-full" />
      {[0, 1, 2].map((fieldset) => (
        <div
          key={fieldset}
          className="space-y-4 rounded-xl border border-card-border p-4 sm:p-5"
        >
          <Block className="h-5 w-36" />
          <div className="max-w-sm space-y-2">
            <Block className="h-3.5 w-44" />
            <Block className="h-11 w-full rounded-lg" />
          </div>
          <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="flex items-start gap-2.5 py-1">
                <Block className="mt-0.5 size-4 shrink-0 rounded" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Block className="h-4 w-3/4" />
                  <Block className="h-3 w-36" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <Block className="h-10 w-44 rounded-lg" />
      <div className={cn(cardClass, "space-y-4 p-5")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <Block className="h-5 w-56 max-w-full" />
            <Block className="h-3.5 w-80 max-w-full" />
          </div>
          <Block className="h-11 w-36 rounded-lg" />
        </div>
        <div className="space-y-2 py-2">
          <div className="flex items-center gap-2">
            <Block className="h-4 w-28" />
            <Block className="h-5 w-24 rounded-full" />
          </div>
          <Block className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
    </div>
  );
}

function ConfigSkeleton() {
  return (
    <div className="space-y-5">
      <Block className="h-4 w-full max-w-3xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((select) => (
          <div key={select} className="space-y-2">
            <Block className="h-3.5 w-20" />
            <Block className="h-11 w-full rounded-lg" />
          </div>
        ))}
      </div>
      <Block className="h-10 w-28 rounded-lg" />
      <ConfigMilestonesSkeleton />
    </div>
  );
}

function ReportFiltersSkeleton() {
  return (
    <div className={cn(cardClass, "space-y-5 p-5")}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4].map((field) => (
          <div key={field} className="space-y-2">
            <Block className="h-3.5 w-24" />
            <Block className="h-11 w-full rounded-lg" />
          </div>
        ))}
      </div>
      <Block className="h-10 w-36 rounded-lg" />
    </div>
  );
}

function ReportResultSkeleton() {
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Block className="h-6 w-52" />
        <Block className="h-10 w-36 rounded-lg" />
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-4 border-y border-card-border py-4">
        {[0, 1, 2].map((kpi) => (
          <div key={kpi} className="space-y-2">
            <Block className="h-3.5 w-28" />
            <Block className="h-6 w-16" />
          </div>
        ))}
      </div>
      <PlainTableSkeleton rows={4} padding="p-4 sm:p-5" />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="divide-y divide-card-border">
      {[0, 1].map((item) => (
        <div key={item} className="space-y-2 py-3">
          <div className="flex items-center gap-2">
            <Block className="h-4 w-32" />
            <Block className="h-5 w-24 rounded-full" />
          </div>
          <Block className="h-3.5 w-4/5" />
          <Block className="h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}

const layoutViews: Record<ContentSkeletonLayout, () => ReactNode> = {
  table: AdminTableSkeleton,
  "items-table": ItemsTableSkeleton,
  "table-plain": () => <PlainTableSkeleton />,
  "review-table": ReviewTableSkeleton,
  summary: SummarySkeleton,
  form: FormSkeleton,
  folders: FoldersSkeleton,
  detail: DetailSkeleton,
  "detail-panel": DetailPanelSkeleton,
  "review-detail": ReviewDetailSkeleton,
  profile: ProfileSkeleton,
  config: ConfigSkeleton,
  "config-milestones": ConfigMilestonesSkeleton,
  "report-filters": ReportFiltersSkeleton,
  "report-result": ReportResultSkeleton,
  list: ListSkeleton,
};

export function ContentSkeleton({
  layout = "table",
}: {
  layout?: ContentSkeletonLayout;
}) {
  const render = layoutViews[layout];
  return (
    <div role="status" data-loading-layout={layout}>
      <span className="sr-only">Cargando...</span>
      <div aria-hidden="true">{render()}</div>
    </div>
  );
}
