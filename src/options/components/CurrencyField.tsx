import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "../../components/ui/button";
import type { CurrencyDefinition } from "../../data/currencies";
import { t } from "../../i18n";
import { CurrencyPicker } from "../../settings/components/CurrencyPicker";

type CurrencyFieldProps = {
  id: string;
  label: string;
  currencies: readonly CurrencyDefinition[];
  value: string;
  favorites: readonly string[];
  describedBy?: string;
  onChange: (code: string) => void;
  onToggleFavorite: (code: string) => void;
};

export function CurrencyField({ id, label, currencies, value, favorites, describedBy, onChange, onToggleFavorite }: CurrencyFieldProps) {
  const [open, setOpen] = useState(false);
  const name = currencies.find((currency) => currency.code === value)?.name ?? "";

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="w-full justify-between border-input bg-clip-border font-normal shadow-none has-[>svg]:px-2.5"
          aria-label={`${label}: ${value} - ${name}`}
          aria-describedby={describedBy}
        >
          <span className="truncate">{value} - {name}</span>
          <ChevronDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          aria-label={t("chooseTargetCurrency")}
          // The minimum is the search field and one row, for very low windows.
          className="z-50 flex max-h-(--radix-popover-content-available-height) min-h-24.5 w-80 max-w-[calc(100vw-1rem)] flex-col gap-2 rounded-lg border bg-popover p-2 text-popover-foreground shadow-md outline-none"
        >
          <CurrencyPicker
            currencies={currencies}
            value={value}
            favorites={favorites}
            listClassName="max-h-72"
            onSelect={(code) => {
              onChange(code);
              setOpen(false);
            }}
            onToggleFavorite={onToggleFavorite}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
