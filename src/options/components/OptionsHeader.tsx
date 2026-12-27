import { t } from "../../i18n";

type OptionsHeaderProps = {
  status: string;
  error: string | null;
};

export function OptionsHeader({ status, error }: OptionsHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div className="mx-auto flex min-h-15 max-w-[1120px] flex-wrap items-center gap-x-3 px-6 py-2 sm:px-8">
        <img className="size-7 shrink-0" src="/icons/icon-128.png" width={28} height={28} alt="" />
        <h1 className="text-xl leading-7 font-semibold tracking-tight">
          {t("settings")}
          <span className="sr-only"> {t("settingsForProduct")}</span>
        </h1>
        {error ? (
          <p role="alert" className="ms-auto max-w-xl text-[0.8125rem] leading-5 text-destructive max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:max-w-none max-lg:border-t max-lg:bg-background max-lg:px-6 max-lg:py-3">{error}</p>
        ) : (
          <p role="status" className="ms-auto text-[0.8125rem] leading-5 text-muted-foreground">{status}</p>
        )}
      </div>
    </header>
  );
}
