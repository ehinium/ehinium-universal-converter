import * as React from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { RadioGroup } from "./ui/radio-group";
import { cn } from "../lib/utils";

export type SegmentedControlItem<Value extends string> = {
  value: Value;
  label: React.ReactNode;
};

export type SegmentedControlProps<Value extends string> = {
  id?: string;
  items: ReadonlyArray<SegmentedControlItem<Value>>;
  value: Value;
  disabled?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  className?: string;
  onValueChange: (value: Value) => void;
};

export function SegmentedControl<Value extends string>({
  id,
  items,
  value,
  disabled = false,
  ariaLabel,
  ariaDescribedBy,
  className,
  onValueChange,
}: SegmentedControlProps<Value>) {
  return (
    <RadioGroup
      id={id}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-disabled={disabled}
      className={cn("grid h-10 w-full grid-cols-3 gap-0 rounded-lg bg-muted p-1", className)}
      onValueChange={(nextValue) => onValueChange(nextValue as Value)}
    >
      {items.map((item) => (
        <label key={item.value} className="min-w-0">
          {/* Unstyled primitive: the styled RadioGroupItem's position and size utilities override sr-only. */}
          <RadioGroupPrimitive.Item data-slot="radio-group-item" value={item.value} className="peer sr-only" />
          <span className={cn(
            "flex h-8 w-full cursor-pointer items-center justify-center rounded-md bg-transparent px-3 text-[0.8125rem] font-medium text-foreground/70 transition-[color,background-color,box-shadow] hover:bg-accent hover:text-accent-foreground peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring peer-disabled:pointer-events-none peer-disabled:opacity-50",
            value === item.value && "bg-background text-foreground shadow-sm hover:bg-background hover:text-foreground"
          )}>
            {item.label}
          </span>
        </label>
      ))}
    </RadioGroup>
  );
}
