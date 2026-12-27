import { useEffect, useRef, useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "../../components/ui/field";
import { Textarea } from "../../components/ui/textarea";
import { t } from "../../i18n";
import { parseDomainList } from "../../services/domainList";

type DomainListFieldProps = {
  id: string;
  label: string;
  stored: readonly string[];
  value: string;
  placeholder: string;
  description: string;
  onChange: (value: string) => void;
  onSave: () => void;
};

export function DomainListField({
  id,
  label,
  stored,
  value,
  placeholder,
  description,
  onChange,
  onSave,
}: DomainListFieldProps) {
  const [checked, setChecked] = useState(false);
  const editedRef = useRef(false);
  const pointerIsDownRef = useRef(false);
  const saveRef = useRef(onSave);
  const invalid = checked ? parseDomainList(value, stored).invalid : [];
  const shownInvalid = invalid
    .slice(0, 3)
    .map((entry) => (entry.length > 40 ? `${entry.slice(0, 40)}…` : entry))
    .join(", ");

  // The list can change between leaving the field and saving it.
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    // Closing the tab does not blur the field first. Only one write gets through then, so an untouched list must not use it.
    const saveEdited = () => {
      if (editedRef.current) saveRef.current();
    };
    const trackPointer = (event: Event) => {
      pointerIsDownRef.current = event.type === "pointerdown";
    };
    const pointerEvents = ["pointerdown", "pointerup", "pointercancel"];
    window.addEventListener("pagehide", saveEdited);
    pointerEvents.forEach((type) => window.addEventListener(type, trackPointer, true));
    return () => {
      window.removeEventListener("pagehide", saveEdited);
      pointerEvents.forEach((type) => window.removeEventListener(type, trackPointer, true));
    };
  }, []);

  function finishEditing(): void {
    // The error or the tidied list can change the height, which would move the button being clicked.
    // Both checks: opening a select swallows "pointerup", and the Menu key leaves ":active" set.
    if (pointerIsDownRef.current && document.querySelector(":active")) {
      setTimeout(finishEditing, 50);
      return;
    }
    editedRef.current = false;
    setChecked(true);
    saveRef.current();
  }

  return (
    <Field className="gap-2 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {stored.length > 0 ? (
          <span className="text-xs text-muted-foreground">{stored.length === 1 ? t("oneSite") : t("siteCount", stored.length.toLocaleString(t("languageCode")))}</span>
        ) : null}
      </div>
      {invalid.length > 0 ? (
        <FieldError id={`${id}-description`} className="-mt-1 text-[0.8125rem] leading-5 [overflow-wrap:anywhere]">
          {invalid.length > 3
            ? t("moreSitesNotSaved", shownInvalid, (invalid.length - 3).toLocaleString(t("languageCode")))
            : t("sitesNotSaved", shownInvalid)}
        </FieldError>
      ) : (
        <FieldDescription id={`${id}-description`} className="text-[0.8125rem] leading-5">
          {description}
        </FieldDescription>
      )}
      <Textarea
        id={id}
        dir="ltr"
        value={value}
        spellCheck={false}
        placeholder={placeholder}
        aria-invalid={invalid.length > 0}
        aria-describedby={`${id}-description`}
        className="max-h-60 min-h-20"
        onChange={(event) => {
          editedRef.current = true;
          setChecked(false);
          onChange(event.currentTarget.value);
        }}
        // Saved when complete: a half-typed address would already switch sites on or off.
        onBlur={finishEditing}
      />
    </Field>
  );
}
