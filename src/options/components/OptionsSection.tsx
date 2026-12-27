import type { ReactNode } from "react";

type OptionsSectionProps = {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
};

export function OptionsSection({
  id,
  title,
  description,
  children,
}: OptionsSectionProps) {
  const titleId = `${id}-title`;

  return (
    <section id={id} aria-labelledby={titleId} tabIndex={-1} className="grid scroll-mt-32 gap-3 outline-none lg:scroll-mt-23">
      <div>
        <h2 id={titleId} className="text-base leading-6 font-semibold text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="max-w-2xl text-[0.8125rem] leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
