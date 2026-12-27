import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Star } from "lucide-react";
import { Input } from "../../components/ui/input";
import type { CurrencyDefinition } from "../../data/currencies";
import { t } from "../../i18n";
import { cn } from "../../lib/utils";
import { groupCurrencies, searchCurrencies } from "../currencySearch";

type CurrencyPickerProps = {
  currencies: readonly CurrencyDefinition[];
  value: string;
  favorites: readonly string[];
  initialQuery?: string;
  listClassName?: string;
  onSelect: (code: string) => void;
  onToggleFavorite: (code: string) => void;
};

/**
 * Search field with its list. Focus stays in the field: up and down move the highlight between
 * currencies, forward and back between a currency and its star, and Enter presses what is highlighted.
 */
export function CurrencyPicker({
  currencies,
  value,
  favorites,
  initialQuery = "",
  listClassName,
  onSelect,
  onToggleFavorite,
}: CurrencyPickerProps) {
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(initialQuery);
  // The order of the list as it opened: a row that jumps away when starred would put another star under the pointer.
  const [pinned] = useState(favorites);
  const [activeCode, setActiveCode] = useState(() => bestMatch(initialQuery));
  const [starIsActive, setStarIsActive] = useState(false);
  const groups = query.trim()
    ? [{ label: "", currencies: searchCurrencies(currencies, query, pinned) }]
    : groupCurrencies(currencies, value, pinned);
  const options = groups.flatMap((group) => group.currencies);
  const activeIndex = options.findIndex((currency) => currency.code === activeCode);

  function bestMatch(text: string): string {
    if (text.trim()) return searchCurrencies(currencies, text, pinned)[0]?.code ?? "";
    return groupCurrencies(currencies, value, pinned)[0].currencies[0].code;
  }

  function highlight(index: number): void {
    const code = options[index]?.code;
    if (!code) return;
    setActiveCode(code);
    document.getElementById(`${listId}-${code}`)?.scrollIntoView({ block: "nearest" });
  }

  function search(nextQuery: string): void {
    setQuery(nextQuery);
    setActiveCode(bestMatch(nextQuery));
    setStarIsActive(false);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const [back, forward] = t("direction") === "rtl" ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
    const caretIsAtEnd = event.currentTarget.selectionStart === query.length;

    if (event.key === "ArrowDown") highlight(Math.min(activeIndex + 1, options.length - 1));
    else if (event.key === "ArrowUp") highlight(Math.max(activeIndex - 1, 0));
    else if (event.key === forward && !starIsActive && caretIsAtEnd && activeIndex >= 0) setStarIsActive(true);
    else if (event.key === back && starIsActive) setStarIsActive(false);
    else if (event.key === "Enter" && activeIndex >= 0) (starIsActive ? onToggleFavorite : onSelect)(activeCode);
    else return;
    event.preventDefault();
  }

  return (
    <>
      <Input
        autoFocus
        role="combobox"
        aria-label={t("searchCurrencies")}
        aria-expanded="true"
        aria-haspopup="grid"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeCode}${starIsActive ? "-star" : ""}` : undefined}
        autoComplete="off"
        spellCheck={false}
        className="shrink-0 text-sm"
        placeholder={t("searchPlaceholder")}
        value={query}
        onChange={(event) => search(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <div
        ref={listRef}
        id={listId}
        role="grid"
        tabIndex={-1}
        aria-label={t("currencies")}
        hidden={options.length === 0}
        // Keep focus in the search field when the list is pressed.
        onMouseDown={(event) => event.preventDefault()}
        className={cn("overflow-y-auto overscroll-contain", listClassName)}
      >
        {groups.map(({ label, currencies: groupOptions }) => (
          <div key={label} role="rowgroup" aria-label={label || undefined}>
            {label ? (
              <p aria-hidden="true" className="px-2.5 pt-3 pb-1 text-xs text-muted-foreground">{label}</p>
            ) : null}
            {groupOptions.map(({ code, name }) => {
              const isActive = code === activeCode;
              const isFavorite = favorites.includes(code);
              return (
                <div
                  key={code}
                  role="row"
                  className={cn(
                    "flex min-h-9 cursor-pointer items-center rounded-md pe-1 text-sm",
                    isActive && "bg-accent text-accent-foreground",
                    isActive && !starIsActive && "outline -outline-offset-1 outline-ring"
                  )}
                  onPointerMove={() => {
                    setActiveCode(code);
                    setStarIsActive(false);
                  }}
                  onClick={() => onSelect(code)}
                >
                  <div
                    id={`${listId}-${code}`}
                    role="gridcell"
                    aria-selected={code === value}
                    className="flex min-w-0 flex-1 items-center gap-3 py-1.5 ps-2.5 pe-2"
                  >
                    <span className="w-10 shrink-0 font-medium">{code}</span>
                    <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                    {code === value ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
                  </div>
                  <div role="gridcell">
                    <button
                      id={`${listId}-${code}-star`}
                      type="button"
                      tabIndex={-1}
                      aria-pressed={isFavorite}
                      aria-label={t("favoriteCurrency", code)}
                      title={t("favoriteCurrency", code)}
                      className={cn(
                        "grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:text-foreground",
                        isFavorite && "text-foreground",
                        isActive && starIsActive && "outline -outline-offset-1 outline-ring"
                      )}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleFavorite(code);
                      }}
                    >
                      <Star aria-hidden="true" className={cn("size-4", isFavorite && "fill-current")} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p role="status" className={options.length > 0 ? "sr-only" : "px-2.5 py-3 text-sm text-muted-foreground"}>
        {options.length > 0
          ? query.trim() && t("foundCount", String(options.length))
          : t("noCurrencyMatches", query.trim())}
      </p>
    </>
  );
}
