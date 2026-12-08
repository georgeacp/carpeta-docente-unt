import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { cn } from "@/utils/cn";

interface SummaryItem {
  label: string;
  value: string | number;
  hint: string;
  attention?: boolean;
}

export function SummaryStrip({
  items,
  loading = false,
}: {
  items: SummaryItem[];
  loading?: boolean;
}) {
  return (
    <dl
      aria-busy={loading}
      className="grid grid-cols-2 gap-5 border-y border-card-border py-5 lg:grid-cols-4"
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-sm text-text-secondary">{item.label}</dt>
          <dd
            className={cn(
              "mt-2 text-3xl font-semibold tracking-tight tabular-nums text-text-primary",
              item.attention && "text-badge-warning-text",
            )}
          >
            {loading ? (
              <>
                <Skeleton className="h-9 w-16 rounded-md bg-card-border motion-reduce:animate-none" />
                <span className="sr-only">Cargando</span>
              </>
            ) : (
              item.value
            )}
          </dd>
          <dd className="mt-1 text-xs leading-5 text-text-tertiary">
            {item.hint}
          </dd>
        </div>
      ))}
    </dl>
  );
}
