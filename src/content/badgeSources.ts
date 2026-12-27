import { parseCurrencies } from "../utils/currencyParser";
import { parseUnits } from "../utils/unitParser";
import { removeBadges } from "./badgeManager";
import { getHiddenPanel } from "./domScanner";
import { groupedPriceAround } from "./groupedPriceDetector";
import { rememberHiddenContent } from "./revealWatcher";
import { querySelectorAllDeep } from "./shadowRoots";

type SourceValue = { currency: string; amount: number } | { raw: string };

/** A price or a measurement on the page, and the texts that state it. */
export type ConversionSource = {
  element: HTMLElement;
  value: SourceValue;
  nodes: { node: Text; data: string }[];
  recordedAt: number;
};

export type OutdatedBadge = { badge: HTMLElement; element: HTMLElement; text: string; value: SourceValue };

const BADGE_SELECTOR = '[data-ehinium-badge="true"]';
const PRICE_GROUP_SELECTOR = '[data-ehinium-price-group="true"]';

/** Keyed by the badge, so that a badge the page removed leaves memory with its source. */
let sources = new WeakMap<HTMLElement, ConversionSource & { wasBeside: boolean }>();
let recordings = 0;

export function describeSource(element: HTMLElement, value: SourceValue, nodes: readonly Text[]): ConversionSource {
  return {
    element,
    value,
    nodes: nodes.map((node) => ({ node, data: node.data })),
    recordedAt: ++recordings,
  };
}

function isBeside(badge: HTMLElement, element: HTMLElement): boolean {
  return element.contains(badge) || !!badge.parentNode?.contains(element);
}

export function recordBadgeSource(badge: HTMLElement, source: ConversionSource): void {
  // Not so for a badge that follows a currency icon in a box of its own.
  sources.set(badge, { ...source, wasBeside: isBeside(badge, source.element) });
}

export function getBadgeSource(badge: HTMLElement): ConversionSource | undefined {
  return sources.get(badge);
}

export function clearBadgeSources(): void {
  sources = new WeakMap();
}

function hasSameNodes({ element, nodes }: ConversionSource): boolean {
  return nodes.every(({ node, data }) => element.contains(node) && node.data === data);
}

/** False once the page has replaced or removed the price or measurement. */
export function isStillStated(source: ConversionSource): boolean {
  const { element, value } = source;
  if (!element.isConnected) return false;
  // The screen-reader copy of a split price can lag behind the price in view.
  const grouped = "currency" in value ? groupedPriceAround(element) : null;
  if (grouped && "currency" in value) return grouped.currency === value.currency && grouped.amount === value.amount;
  if (hasSameNodes(source)) return true;

  const states = (text: string, before = Infinity) => "raw" in value
    ? parseUnits(text).some((match) => match.raw === value.raw) && text.indexOf(value.raw) < before
    : parseCurrencies(text).some((match) =>
      match.currency === value.currency && match.amount === value.amount && match.start < before);
  const node = source.nodes[0]?.node;
  if (node && element.contains(node)) {
    if (states(node.data)) return true;
    const recorded = source.nodes.map(({ data }) => data).join("");
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(element, element.childNodes.length);
    const text = range.toString();
    // A search highlight splits the text: it still reads the same from here on. Otherwise the price
    // has to begin in this text, as another line of the element can state an equal one.
    return text.startsWith(recorded) || states(text.slice(0, node.length + recorded.length), node.length);
  }
  // Texts divided by a line break run together in their parent ("5 kgGross"), so each also counts alone.
  const ownTexts = [...element.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent ?? "");
  return [element.textContent ?? "", ...ownTexts].some((text) => states(text));
}

/** True when the page has replaced or removed the text a badge converts, or moved it away from the badge. */
export function isBadgeOutdated(badge: HTMLElement): boolean {
  const source = sources.get(badge);
  return !source || !isStillStated(source) || (source.wasBeside && !isBeside(badge, source.element));
}

/**
 * The badges on the page whose text changed. Two kinds go at once: those made
 * before the last settings change, which have no source, and those wrapped with
 * their price, which scans pass over as long as the wrapper stands.
 */
export function findOutdatedBadges(): OutdatedBadge[] {
  const outdated: OutdatedBadge[] = [];
  for (const badge of querySelectorAllDeep<HTMLElement>(BADGE_SELECTOR)) {
    if (!isBadgeOutdated(badge)) continue;
    const source = sources.get(badge);
    if (source) outdated.push({ badge, element: source.element, text: source.element.textContent ?? "", value: source.value });
    if (!source || badge.closest(PRICE_GROUP_SELECTOR)) removeBadges(badge);
  }
  return outdated;
}

export function badgeRecordings(): number {
  return recordings;
}

/**
 * A price whose text moved to other nodes (a search highlight) got a badge
 * there since `start`: the one left at its old place goes.
 */
export function removeSupersededBadges(start: number): void {
  const badges = querySelectorAllDeep<HTMLElement>(BADGE_SELECTOR);
  const elementsByPrice = new Map<string, HTMLElement[]>();
  for (const badge of badges) {
    const source = sources.get(badge);
    if (!source || !("currency" in source.value) || source.recordedAt <= start) continue;
    const price = `${source.value.currency}|${source.value.amount}`;
    const elements = elementsByPrice.get(price);
    if (elements) elements.push(source.element);
    else elementsByPrice.set(price, [source.element]);
  }
  if (elementsByPrice.size === 0) return;
  for (const badge of badges) {
    const source = sources.get(badge);
    if (!source || !("currency" in source.value) || source.recordedAt > start || hasSameNodes(source)) continue;
    const elements = elementsByPrice.get(`${source.value.currency}|${source.value.amount}`);
    if (elements?.some((element) => source.element.contains(element))) removeBadges(badge);
  }
}

/**
 * Removes what a scan left of the badges it found outdated. Where the text has
 * changed again meanwhile, the next scan replaces the badge without a gap.
 */
export function removeOutdatedBadges(found: readonly OutdatedBadge[]): void {
  for (const { badge, element, text } of found) {
    if (element.textContent !== text) continue;
    if (badge.isConnected && isBadgeOutdated(badge)) removeBadges(badge);
    // Scans skip a closed tab: its new value gets a badge when the page reveals it.
    if (element.isConnected) rememberHiddenContent(getHiddenPanel(element));
  }
}
