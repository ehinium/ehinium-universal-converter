import { useLayoutEffect, useRef } from "react";
import { createProtectedBadgeHost } from "../../content/badgeHost";
import type { BadgeStyle } from "../../types/settings";

/** Uses the badge of web pages itself, so it can't look different from it. The sample is a measurement because that needs no exchange rate. */
export function BadgePreview({ badgeStyle }: { badgeStyle: BadgeStyle }) {
  const sampleRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const badge = createProtectedBadgeHost("2.27 kg", "", "", badgeStyle);
    sampleRef.current?.append(badge);
    return () => badge.remove();
  }, [badgeStyle]);

  // On a page the badge takes the color of the text beside it, and 7% of it as its background.
  return (
    <p
      ref={sampleRef}
      inert
      dir="ltr"
      className="text-center text-sm leading-6 [--euc-badge-background:color-mix(in_srgb,currentColor_7%,transparent)] [--euc-badge-color:currentColor]"
    >
      5 lb
    </p>
  );
}
