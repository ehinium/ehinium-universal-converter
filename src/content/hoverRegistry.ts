import { composedParent } from "./shadowRoots";

export type HoverTarget = {
  element: HTMLElement;
  content: string;
};

const EXTENSION_TITLE_OWNER_SELECTOR =
  "[data-ehinium-badge], [data-ehinium-hover], [data-ehinium-converted]";

/** A text that states the price, the element that holds all of it, and whether it still does. */
type Statement = { node?: Node; element?: HTMLElement; isCurrent: () => boolean };
type HoverConversion = { content: string; statements: Statement[] };
type HoverConversions = { conversions: Map<string, HoverConversion>; pruneAt: number };

/** The tooltip text at this moment: empty once the page has replaced the price. */
let hoverTargets = new WeakMap<HTMLElement, () => string>();
let hoverIdentities = new WeakMap<HTMLElement, HoverConversions>();

export function removeExtensionOwnedTitle(element: HTMLElement): void {
  if (element.matches(EXTENSION_TITLE_OWNER_SELECTOR)) {
    element.removeAttribute("title");
  }
}

export function removeExtensionOwnedTitles(root: ParentNode): void {
  if (root instanceof HTMLElement) {
    removeExtensionOwnedTitle(root);
  }

  for (const element of root.querySelectorAll<HTMLElement>(
    EXTENSION_TITLE_OWNER_SELECTOR
  )) {
    element.removeAttribute("title");
  }
}

function setHoverContent(element: HTMLElement, content: () => string): void {
  removeExtensionOwnedTitle(element);
  hoverTargets.set(element, content);
}

export function registerHoverTarget(
  element: HTMLElement,
  content: string
): void {
  setHoverContent(element, () => content);
}

export function getHoverTarget(element: HTMLElement): HoverTarget | null {
  const content = hoverTargets.get(element)?.();
  return content ? { element, content } : null;
}

export function getClosestHoverTarget(element: HTMLElement): HoverTarget | null {
  let current: Element | null = element;

  while (current) {
    const target = getHoverTarget(current as HTMLElement);

    if (target) {
      return target;
    }

    // Out of a web component's shadow root into the tile that holds it.
    current = composedParent(current);
  }

  return null;
}

function isCurrentConversion({ statements }: HoverConversion): boolean {
  return statements.some((statement) => statement.isCurrent());
}

/**
 * `combine` keeps every conversion registered on the element, one per line:
 * a swatch tile whose price and list price both lost their badges shows both.
 * Otherwise the latest new conversion replaces the tooltip.
 */
export function registerHoverConversionTarget(
  element: HTMLElement,
  content: string,
  identity: string,
  combine = false,
  statement: Statement = { isCurrent: () => true }
): boolean {
  const entry = hoverIdentities.get(element) ?? { conversions: new Map<string, HoverConversion>(), pruneAt: 8 };
  const { conversions } = entry;
  hoverIdentities.set(element, entry);
  // Checked now and then: each check reads the page once per conversion.
  if (conversions.size >= entry.pruneAt) {
    for (const [key, conversion] of conversions) if (!isCurrentConversion(conversion)) conversions.delete(key);
    entry.pruneAt = 2 * conversions.size + 8;
  }
  const known = conversions.get(identity);
  // An equal price elsewhere in the tile keeps the conversion when this one goes.
  const other = known?.statements.find(({ node, isCurrent }) => node !== statement.node && isCurrent());
  const isKnown = !!known && isCurrentConversion(known);
  const conversion = isKnown ? known : { content, statements: [] };
  conversion.content = content;
  conversion.statements = other ? [other, statement] : [statement];
  conversions.set(identity, conversion);
  if (isKnown && !combine && getHoverTarget(element)) return false;
  setHoverContent(element, () => (combine ? [...conversions.values()] : [conversion])
    .filter(isCurrentConversion)
    .map((shown) => shown.content)
    .join("\n"));
  return !isKnown;
}

/** Forgets the replaced prices whose tooltip covers the node, and returns the elements that held them. */
export function takeOutdatedHoverSources(node: Node): HTMLElement[] {
  const elements: HTMLElement[] = [];
  for (let current = node instanceof Element ? node : composedParent(node); current; current = composedParent(current)) {
    const conversions = hoverIdentities.get(current as HTMLElement)?.conversions;
    for (const [key, conversion] of conversions ?? []) {
      if (isCurrentConversion(conversion)) continue;
      conversions!.delete(key);
      elements.push(...conversion.statements.flatMap(({ element }) => element ?? []));
    }
  }
  return elements;
}

export function clearHoverTargets(): void {
  hoverTargets = new WeakMap<HTMLElement, () => string>();
  hoverIdentities = new WeakMap<HTMLElement, HoverConversions>();
}
