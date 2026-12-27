import { Settings } from "lucide-react";
import { Button } from "../../components/ui/button";
import { t } from "../../i18n";

export function PopupHeader({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <header className="flex items-center gap-2">
      <img className="size-5 shrink-0" src="/icons/icon-48.png" width={20} height={20} alt="" />
      <h1 className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">
        ehinium Universal Converter
      </h1>
      <Button type="button" variant="ghost" size="sm" className="-me-2 text-[0.8125rem]" onClick={onOpenSettings}>
        <Settings aria-hidden="true" />
        {t("settings")}
      </Button>
    </header>
  );
}
