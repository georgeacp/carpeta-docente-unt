"use client";

import {
  Select,
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/tailgrids/core/select";
import { cn } from "@/utils/cn";

const PREFIX = "opcion:";

export interface SelectOption {
  id: string | number;
  nombre: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  id?: string;
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: SelectOption[];
  emptyLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-describedby"?: string;
  className?: string;
  labelClassName?: string;
  triggerClassName?: string;
}

/**
 * Reusable accessible single-select field styled with Tailgrids/React Aria.
 */
export function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  emptyLabel,
  placeholder,
  disabled,
  required,
  "aria-describedby": ariaDescribedBy,
  className,
  labelClassName,
  triggerClassName,
}: SelectFieldProps) {
  const stringValue = String(value);
  const hasSelection =
    options.some((option) => String(option.id) === stringValue) ||
    (emptyLabel !== undefined && stringValue === "");

  const disabledKeys = options
    .filter((option) => option.disabled)
    .map((option) => PREFIX + String(option.id));

  return (
    <Select
      id={id}
      className={cn("min-w-0 gap-1", className)}
      value={hasSelection ? PREFIX + stringValue : null}
      onChange={(key) => {
        if (key == null) return;
        onChange(String(key).slice(PREFIX.length));
      }}
      placeholder={placeholder}
      isDisabled={disabled}
      isRequired={required}
      disabledKeys={disabledKeys}
      aria-describedby={ariaDescribedBy}
    >
      <SelectLabel className={cn("text-sm font-medium text-text-secondary", labelClassName)}>
        {label}
      </SelectLabel>
      <SelectTrigger className={cn("min-h-11 w-full min-w-0 text-left", triggerClassName)}>
        <SelectValue className="min-w-0 truncate" />
        <SelectIndicator />
      </SelectTrigger>
      <SelectContent>
        {emptyLabel !== undefined && (
          <SelectItem id={PREFIX} textValue={emptyLabel}>
            {emptyLabel}
          </SelectItem>
        )}
        {options.map((option) => (
          <SelectItem
            key={option.id}
            id={PREFIX + String(option.id)}
            textValue={option.nombre}
            isDisabled={option.disabled}
          >
            {option.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
