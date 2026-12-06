import { cn } from "@/utils/cn";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const tableRootStyles = cva(
  "min-w-full border-collapse text-left",
  {
    variants: {
      fullBleed: {
        true: "border-y border-card-border",
        false: "",
      },
    },
    defaultVariants: {
      fullBleed: false,
    },
  },
);

type TableRootProps = ComponentProps<"table"> &
  VariantProps<typeof tableRootStyles> & {
    containerClassName?: string;
    containerProps?: ComponentProps<"div">;
  };

export function TableRoot({
  className,
  fullBleed,
  containerClassName,
  containerProps,
  ...props
}: TableRootProps) {
  return (
    <div
      {...containerProps}
      className={cn("w-full overflow-x-auto", containerClassName)}
    >
      <table className={cn(tableRootStyles({ fullBleed }), className)} {...props} />
    </div>
  );
}

const tableHeaderStyles = cva(
  "bg-background-gray-secondary_alt text-text-secondary [&_tr]:border-y [&_tr]:border-card-border",
);

export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn(tableHeaderStyles(), className)} {...props} />;
}

const tableBodyStyle = cva(
  "[&>tr]:border-b [&>tr]:border-card-border [&>tr:last-child]:border-b-0 [&>tr]:transition-colors [&>tr:not([data-empty='true']):hover]:bg-background-gray-primary/70",
);

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn(tableBodyStyle(), className)} {...props} />;
}

const tableHeadStyles = cva(
  "px-4 py-2.5 text-xs leading-4 font-semibold whitespace-nowrap text-text-secondary sm:px-6",
);

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn(tableHeadStyles(), className)} {...props} />;
}

const tableRowStyles = cva("align-middle");

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn(tableRowStyles(), className)} {...props} />;
}

const tableCellStyles = cva(
  "px-4 py-3.5 align-middle text-sm leading-5 font-normal text-text-primary sm:px-6",
);

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn(tableCellStyles(), className)} {...props} />;
}
