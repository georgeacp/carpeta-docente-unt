"use client";

import { cn } from "@/utils/cn";
import { Check, ChevronDown } from "@tailgrids/icons";
import type { ComponentProps } from "react";
import React, { createContext, useContext } from "react";
import {
  type ButtonProps as AriaButtonProps,
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  Button,
  composeRenderProps,
  DialogTrigger,
  FieldError,
  Header,
  type Key,
  Label,
  type LabelProps,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  ListBoxSection,
  type ListBoxSectionProps,
  Popover,
  type PopoverProps,
  SelectValue,
  type SelectValueProps,
  Separator,
  Text,
  type TextProps,
  type ValidationResult,
} from "react-aria-components";
import { ButtonProps, buttonStyles } from "./button";

interface SelectContextValue {
  selectionMode: "multiple";
  value?: Iterable<Key>;
  onChange?: (value: Key[]) => void;
  isRequired?: boolean;
  isInvalid?: boolean;
  name?: string;
}

const SelectContext = createContext<SelectContextValue | null>(null);

// Select (Root)

interface BaseSelectProps<T extends object> extends Omit<
  AriaSelectProps<T>,
  | "children"
  | "selectionMode"
  | "selectedKeys"
  | "defaultSelectedKeys"
  | "onSelectionChange"
  | "value"
  | "onChange"
> {
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: ValidationResult) => string);
  items?: Iterable<T>;
}

export type SelectProps<T extends object> = BaseSelectProps<T> &
  (
    | {
        selectionMode: "multiple";
        value?: Iterable<Key>;
        onChange?: (value: Key[]) => void;
        children?: React.ReactNode;
      }
    | {
        selectionMode?: "single";
        value?: Key | null;
        onChange?: (value: Key | null) => void;
        children?: AriaSelectProps<T>["children"];
      }
  );

export function Select<T extends object>({ className, ...props }: SelectProps<T>) {
  if (props.selectionMode === "multiple") {
    const childrenArray = React.Children.toArray(props.children);

    const label = childrenArray.find(
      (child) => React.isValidElement(child) && child.type === SelectLabel,
    );

    const description = childrenArray.find(
      (child) => React.isValidElement(child) && child.type === SelectDescription,
    );

    const trigger = childrenArray.find(
      (child) => React.isValidElement(child) && child.type === SelectTrigger,
    );

    const content = childrenArray.find(
      (child) => React.isValidElement(child) && child.type === SelectContent,
    );

    const errorMessage = childrenArray.find(
      (child) => React.isValidElement(child) && child.type === SelectErrorMessage,
    );

    const selectedKeys = Array.from(props.value ?? []);
    const isValueEmpty = selectedKeys.length === 0;

    const isInvalid = props.isInvalid || (props.isRequired && isValueEmpty);

    return (
      <SelectContext.Provider value={{ ...props, value: selectedKeys, isInvalid }}>
        <div
          className={cn("group inline-flex flex-col gap-2", className)}
          data-required={props.isRequired || undefined}
          data-invalid={isInvalid || undefined}
        >
          {label}
          {description}
          <DialogTrigger>
            {trigger}
            {content}
          </DialogTrigger>
          {errorMessage}
          {props.name && (
            <select
              name={props.name}
              multiple
              required={props.isRequired}
              value={selectedKeys.map(String)}
              onChange={() => {}}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            >
              {selectedKeys.map((key) => (
                <option key={key.toString()} value={key.toString()}>
                  {key}
                </option>
              ))}
            </select>
          )}
        </div>
      </SelectContext.Provider>
    );
  }

  const {
    value,
    onChange,
    selectionMode: _selectionMode,
    ...restProps
  } = props;
  void _selectionMode;

  return (
    <AriaSelect
      {...restProps}
      className={composeRenderProps(className, (cls) => cn("group flex w-full flex-col gap-2", cls))}
      selectedKey={value}
      onSelectionChange={onChange}
    >
      {props.children}
    </AriaSelect>
  );
}

// SelectTrigger

interface SelectTriggerProps extends AriaButtonProps {
  isInvalid?: boolean;
  variant?: ButtonProps["variant"];
  appearance?: ButtonProps["appearance"];
  iconOnly?: ButtonProps["iconOnly"];
  size?: ButtonProps["size"];
}

function SelectTrigger({
  className,
  variant,
  appearance = "outline",
  iconOnly,
  size,
  isInvalid: isInvalidProp,
  children,
  ...props
}: SelectTriggerProps) {
  const context = useContext(SelectContext);
  const isInvalid = context?.isInvalid || isInvalidProp;

  return (
    <Button
      className={composeRenderProps(className, (cls) =>
        cn(
          buttonStyles({
            variant,
            appearance,
            iconOnly,
            size,
          }),
          "justify-between border-card-border bg-button-primary-outline-background pr-2.5 pl-3 text-sm shadow-xs group-data-invalid:border-input-error-focus-border hover:bg-button-primary-outline-hover-background group-data-invalid:data-focus-visible:ring-input-error-focus-border/20",
          cls,
        ),
      )}
      {...(isInvalid !== undefined ? { "data-invalid": isInvalid || undefined } : {})}
      {...props}
    >
      {children}
    </Button>
  );
}

SelectTrigger.displayName = "SelectTrigger";

// SelectDisplayValue

function SelectDisplayValue<T extends object>({ className, ...props }: SelectValueProps<T>) {
  return (
    <SelectValue
      className={composeRenderProps(className, (cls) =>
        cn("truncate data-placeholder:text-input-placeholder-text-color", cls),
      )}
      {...props}
    />
  );
}

// Select Indicator

function SelectIndicator({ className, children, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 text-text-100 transition-transform",
        !children && "group-data-open:rotate-180",
        className,
      )}
      {...props}
    >
      {children ?? <ChevronDown className="size-4" />}
    </span>
  );
}

// Select Content

type SelectContentProps = PopoverProps;

function SelectContent({ children, className, ...props }: SelectContentProps) {
  const context = useContext(SelectContext);

  if (context) {
    // Multiple selection mode - render ListBox with context props
    return (
      <Popover
        className={composeRenderProps(className, (cls) =>
          cn(
            "w-(--trigger-width) overflow-auto rounded-lg bg-dropdowns-background shadow-md",
            "duration-100 outline-none data-entering:animate-in data-entering:fade-in-0 data-entering:zoom-in-95 data-exiting:animate-out data-exiting:overflow-hidden data-exiting:fade-out-0 data-exiting:zoom-out-95 data-[placement^=bottom]:slide-in-from-top-2 data-[placement^=top]:slide-in-from-bottom-2 data-[placement^=left]:slide-in-from-right-2 data-[placement^=right]:slide-in-from-left-2",
            cls,
          ),
        )}
        {...props}
      >
        <ListBox
          className="bg-background-white-secondary p-1.5 outline-none"
          selectionMode={context.selectionMode}
          selectedKeys={new Set(context.value ?? [])}
          onSelectionChange={(keys) => {
            if (context.onChange) {
              context.onChange(Array.from(keys));
            }
          }}
        >
          {children}
        </ListBox>
      </Popover>
    );
  }

  // Single selection mode (standard Select)
  return (
    <Popover
      className={composeRenderProps(className, (cls) =>
        cn(
          "z-60 max-h-60 w-(--trigger-width) overflow-auto rounded-lg border border-card-border bg-background-white-secondary shadow-md",
          "duration-100 outline-none data-entering:animate-in data-entering:fade-in-0 data-entering:zoom-in-95 data-exiting:animate-out data-exiting:overflow-hidden data-exiting:fade-out-0 data-exiting:zoom-out-95 data-[placement^=bottom]:slide-in-from-top-2 data-[placement^=top]:slide-in-from-bottom-2 data-[placement^=left]:slide-in-from-right-2 data-[placement^=right]:slide-in-from-left-2",
          cls,
        ),
      )}
      {...props}
    >
      <ListBox className="p-1.5 outline-none">{children}</ListBox>
    </Popover>
  );
}

SelectContent.displayName = "SelectContent";

// Select Item

function SelectItem({ className, children, ...props }: ListBoxItemProps) {
  return (
    <ListBoxItem
      className={composeRenderProps(className, (cls) =>
        cn(
          "group/item relative flex w-full cursor-pointer items-center gap-3 rounded-md py-1 pr-7 pl-1.5 text-sm text-text-secondary outline-hidden transition-colors duration-200 select-none focus:bg-background-gray-secondary_alt focus:text-text-primary data-focused:bg-background-gray-secondary_alt data-focused:text-text-primary",
          "data-disabled:pointer-events-none data-disabled:text-input-disabled-text",
          cls,
        ),
      )}
      {...props}
    >
      {composeRenderProps(children, (content, renderProps) => (
        <>
          {content}
          {renderProps.isSelected && (
            <span className="absolute right-1 flex size-5 items-center justify-center">
              <Check className="size-5" />
            </span>
          )}
        </>
      ))}
    </ListBoxItem>
  );
}

// Select Section

function SelectSection<T extends object>({ className, ...props }: ListBoxSectionProps<T>) {
  return <ListBoxSection {...props} className={cn("", className)} />;
}

// Select Header

function SelectHeader({ className, ...props }: ComponentProps<typeof Header>) {
  return (
    <Header
      {...props}
      className={cn("px-3 py-2 text-sm font-medium text-text-100 select-none", className)}
    />
  );
}

// Select Separator

function SelectSeparator({ className, ...props }: ComponentProps<"hr">) {
  return (
    <Separator
      className={cn("mx-1 my-1 h-px border-none bg-(--border-color-base-100)", className)}
      {...props}
    />
  );
}

// Select Label

function SelectLabel({ className, ...props }: LabelProps) {
  return (
    <Label
      className={cn("max-w-fit text-sm font-medium text-input-label-text select-none", className)}
      {...props}
    />
  );
}

SelectLabel.displayName = "SelectLabel";

// Select Description

function SelectDescription({ className, ...props }: TextProps) {
  return (
    <Text
      slot="description"
      className={cn("text-sm font-normal text-text-50", className)}
      {...props}
    />
  );
}

SelectDescription.displayName = "SelectDescription";

// Select Error Message

function SelectErrorMessage({ className, ...props }: TextProps) {
  const context = useContext(SelectContext);

  if (context?.selectionMode === "multiple") {
    if (!context.isInvalid) {
      return null;
    }

    return <Text {...props} className={cn("text-sm font-normal text-input-error", className)} />;
  }

  return (
    <FieldError className={cn("text-sm font-normal text-input-error", className)} {...props} />
  );
}

SelectErrorMessage.displayName = "SelectErrorMessage";

export {
  SelectContent,
  SelectDescription,
  SelectErrorMessage,
  SelectHeader,
  SelectIndicator,
  SelectItem,
  SelectLabel,
  SelectSection,
  SelectSeparator,
  SelectTrigger,
  SelectDisplayValue as SelectValue,
};
