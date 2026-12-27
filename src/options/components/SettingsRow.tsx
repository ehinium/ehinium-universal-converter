import type { ReactNode } from "react";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";

export const settingsRowLabelClassName = "text-sm leading-5 font-medium";

type SettingsRowProps = {
  label: string;
  description?: string;
  htmlFor?: string;
  /** For a control that `htmlFor` can't name, such as a group of buttons. */
  descriptionId?: string;
  children: ReactNode;
  /** Keeps a small control, such as a switch, beside its label at every width. */
  inline?: boolean;
};

export function SettingsRow({
  label,
  description,
  htmlFor,
  descriptionId = htmlFor && `${htmlFor}-description`,
  children,
  inline = false,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        "flex min-h-14 justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-6",
        inline ? "items-center" : "flex-col"
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className={settingsRowLabelClassName}>{label}</Label>
        ) : (
          <p className={settingsRowLabelClassName}>{label}</p>
        )}
        {description ? (
          <p id={descriptionId} className="text-[0.8125rem] leading-5 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <div className={cn("min-w-0 shrink-0", !inline && "w-full sm:w-72 sm:max-w-[50%]")}>{children}</div>
    </div>
  );
}
