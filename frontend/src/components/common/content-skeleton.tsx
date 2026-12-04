"use client";

import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { useI18n } from "@/context/i18n-context";

type Layout = "table" | "summary" | "form" | "folders" | "detail";
const shape = "rounded-md bg-card-border motion-reduce:animate-none";

export function ContentSkeleton({ layout = "table" }: { layout?: Layout }) {
  const { t } = useI18n();

  return (
    <div role="status" data-loading-layout={layout}>
      <span className="sr-only">{t("common.loading")}</span>
      <div aria-hidden="true" className={layout === "folders" ? undefined : "rounded-xl border border-card-border bg-card-background"}>
        {layout === "summary" ? (
          <div className="grid grid-cols-2 divide-x divide-card-border lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="space-y-3 p-5">
                <Skeleton className={shape + " w-4/5"} />
                <Skeleton className={shape + " h-8 w-12"} />
                <Skeleton className={shape + " w-3/5"} />
              </div>
            ))}
          </div>
        ) : layout === "form" ? (
          <div className="space-y-5 p-5">
            {[0, 1, 2].map((item) => (
              <div key={item} className="space-y-2">
                <Skeleton className={shape + " w-24"} />
                <Skeleton className={shape + " h-11 w-full"} />
              </div>
            ))}
            <Skeleton className={shape + " ml-auto h-11 w-32"} />
          </div>
        ) : (
          <>
            {layout !== "folders" && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border p-5">
                <Skeleton className={shape + " h-5 w-36"} />
                <Skeleton className={shape + " h-10 w-28"} />
              </div>
            )}
            <div className="divide-y divide-card-border px-5">
              {[0, 1, 2].map((item) => (
                <div key={item} className={layout === "table" ? "grid grid-cols-2 gap-5 py-5 sm:grid-cols-4" : "space-y-3 py-5"}>
                  <Skeleton className={shape + " w-4/5"} />
                  <Skeleton className={shape + " w-3/5"} />
                  <Skeleton className={shape + (layout === "table" ? " hidden w-3/5 sm:block" : " w-2/5")} />
                  {layout === "table" && <Skeleton className={shape + " hidden w-3/5 sm:block"} />}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
