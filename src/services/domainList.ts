export type ParsedDomains = {
  domains: string[];
  invalid: string[];
};

/**
 * Accepts what people paste (full addresses, "*.example.com") and keeps the site it stands for.
 * "www." stays: the popup stores it, and dropping it would widen that rule to every subdomain.
 */
export function toDomain(entry: string): string | null {
  try {
    const address = entry.includes("://") ? entry : `https://${entry}`;
    // Removed before parsing: Chrome turns "*" into "%2A".
    const { hostname } = new URL(address.replace(/:\/\/(?:\*?\.)+/u, "://"));
    const domain = hostname.replace(/\.+$/u, "");
    return /^[^*%]+\.[^*%]+$/u.test(domain) || domain === "localhost" ? domain : null;
  } catch {
    return null;
  }
}

/** `stored`: rules already in use. The popup also saves hosts such as "intranet", which would not pass as typed text. */
export function parseDomainList(text: string, stored: readonly string[] = []): ParsedDomains {
  const domains = new Set<string>();
  const invalid: string[] = [];

  for (const entry of text.split(/[\s,;،؛]+/u)) {
    if (!entry) continue;
    const domain = stored.includes(entry) ? entry : toDomain(entry);
    if (domain) domains.add(domain);
    else invalid.push(entry);
  }

  return { domains: [...domains], invalid };
}

/** The draft after its list changed elsewhere: the new list plus what was typed but not stored yet. */
export function mergeDraft(draft: string, shown: readonly string[], next: readonly string[]): string {
  const entriesOf = (text: string) => Object.values(parseDomainList(text, shown)).flat();
  // Compared entry by entry: a line stored by an earlier version can hold several sites.
  const known = entriesOf([...shown, ...next].join("\n"));
  const typed = entriesOf(draft).filter((entry) => !known.includes(entry));
  const lines = [...next, ...typed];
  // The next site typed or pasted must start on a line of its own.
  return lines.join("\n") + (lines.length > 0 && /(^|\n)$/u.test(draft) ? "\n" : "");
}
