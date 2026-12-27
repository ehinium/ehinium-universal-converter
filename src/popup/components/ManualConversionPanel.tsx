import type { RefObject } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import type { ManualConversionResult } from "../../services/selectedTextConverter";
import type { ManualFeedback } from "../../settings/manualFeedback";
import { t } from "../../i18n";
import { cn } from "../../lib/utils";
import { keepSignsInPlace } from "../../utils/displayFormatting";

type ManualConversionPanelProps = {
  input: string;
  result: ManualConversionResult | null;
  feedback: ManualFeedback;
  unitExample: string;
  isConverting: boolean;
  copyLabel: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onInputChange: (value: string) => void;
  onBlur: (value: string) => void;
  onPaste: () => void;
  onCopy: () => void;
};

export function ManualConversionPanel({
  input,
  result,
  feedback,
  unitExample,
  isConverting,
  copyLabel,
  inputRef,
  onInputChange,
  onBlur,
  onPaste,
  onCopy,
}: ManualConversionPanelProps) {
  return (
    <section aria-label={t("convertValue")} className="grid gap-2">
      <Label htmlFor="manual-conversion-input">{t("convertValue")}</Label>
      <Input
        ref={inputRef}
        id="manual-conversion-input"
        className="text-sm"
        // "100 EUR" would read "EUR 100" in a right-to-left field.
        dir={input ? "auto" : undefined}
        value={input}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={feedback.invalid}
        aria-describedby="manual-conversion-state"
        placeholder={t("valueExample", unitExample)}
        onChange={(event) => onInputChange(event.target.value)}
        onBlur={(event) => onBlur(event.target.value)}
        onPaste={onPaste}
      />
      {/* Fixed minimum height: the popup must not resize while a value is typed. */}
      <div className="flex min-h-9 items-center justify-between gap-3">
        <div id="manual-conversion-state" aria-live="polite" className={cn("min-w-0", !result && "self-start")}>
          {result ? (
            <output dir="auto" className="text-xl leading-7 font-semibold tabular-nums [overflow-wrap:anywhere]">
              {keepSignsInPlace(result.converted)}
            </output>
          ) : (
            <p className={cn("text-[0.8125rem] leading-5 text-muted-foreground", feedback.tone === "error" && !isConverting && "text-destructive")}>
              {isConverting ? t("converting") : feedback.message}
            </p>
          )}
        </div>
        {result ? (
          <Button type="button" variant="outline" size="sm" aria-live="polite" onClick={onCopy}>
            {copyLabel === t("copied") ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copyLabel}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
