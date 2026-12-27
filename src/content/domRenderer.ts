import {
  parseCurrencies,
  type CurrencyMatch,
} from "../utils/currencyParser";
import {
  formatBadgeCurrency,
  formatConvertedCurrency,
  formatConvertedUnit,
  formatSourceCurrency,
  formatSourceUnit,
} from "../utils/displayFormatting";
import type {
  BadgeStyle,
  BadgeVisibility,
  ConverterMode,
  NumberFormat,
  TargetLengthUnit,
  TargetTemperatureUnit,
  TargetWeightUnit,
  UnitSystem,
} from "../types/settings";
import { convertUnit, resolveTargetUnit, unitSystemOf } from "../utils/unitConverter";
import { parseUnits, unitMatchAmounts } from "../utils/unitParser";
import type { UnitCode, UnitMatch } from "../utils/unitTypes";
import {
  applyBadgeColorContext,
  createBadge,
  findBadge,
  getPriceContainer,
  insertBadgeAfter,
  insertBadgeAfterTextNode,
  isBadgeAfterTextNode,
  markBadge,
  moveBadgeAfterTextNode,
  readBadgeColorContext,
  refreshBadgeColorContext,
  removeBadges,
  serializeBadgeKey,
  type BadgeKey,
  type UnitBadgeKey,
} from "./badgeManager";
import {
  clearBadgeSources,
  describeSource,
  findOutdatedBadges,
  getBadgeSource,
  isStillStated,
  recordBadgeSource,
  type ConversionSource,
} from "./badgeSources";
import { debugLog } from "./debug";
import { isInsideExcludedContent } from "./domExclusions";
import { SCREEN_READER_ONLY_SELECTOR } from "./domScanner";
import { escapeClippedBadge, isBadgeClipped, type BadgeSource } from "./badgePlacement";
import { rememberHiddenContent } from "./revealWatcher";
import { getKnownShadowRoots } from "./shadowRoots";
import {
  groupedPriceAround,
  detectGroupedPricesForTextNodes,
  detectGroupedPricesInRoots,
} from "./groupedPriceDetector";
import { evaluateAnchorSafety, selectPriceAnchor } from "./priceAnchor";
import {
  collectSourceTextFragments,
  discoverCurrencyMatchesInRoots,
  withSourceTextMemo,
  type CurrencyDomMatch,
} from "./currencyDomMatches";
import {
  getDuplicateDecision,
  recordProcessedMatch,
} from "./currencyMatchState";
import {
  clearHoverTargets,
  registerHoverConversionTarget,
} from "./hoverRegistry";
import {
  clearBadgeVisibilityRecords,
  registerBadgeVisibility,
} from "./badgeVisibility";
import {
  beginVisualSourceReconciliationBatch,
  canonicalizePriceCandidates,
  clearVisualSourceRegistry,
  discoverPriceCandidates,
  reconcileCanonicalVisualSource,
  registerCanonicalVisualSource,
  type PriceCandidate,
} from "./priceCandidatePipeline";
import { reconcileBadgeHosts } from "./badgeHost";
import {
  clearBadgeHostRegistry,
  reconcileRemovedBadgeHosts,
  registerStandaloneBadgeHost,
} from "./badgeHostRegistry";
import { incrementPerfCounter, measureSync } from "./perfDiagnostics";

const PERF_DIAGNOSTICS_ENABLED = typeof __EUC_PERF_DIAGNOSTICS__ !== "undefined" && __EUC_PERF_DIAGNOSTICS__;
let latestCurrencyRenderAccounting = {
  convertedCandidates: 0,
  rendererRejectedCandidates: 0,
};

export function getCurrencyRenderAccounting(): Readonly<typeof latestCurrencyRenderAccounting> {
  return { ...latestCurrencyRenderAccounting };
}

export type RenderConversionOptions = {
  enabled: boolean;
  targetCurrency: string;
  converterMode: ConverterMode;
  renderCurrencies?: boolean;
  renderUnits?: boolean;
  badgeStyle: BadgeStyle;
  badgeVisibility: BadgeVisibility;
  unitSystem: UnitSystem;
  targetLengthUnit: TargetLengthUnit;
  targetWeightUnit: TargetWeightUnit;
  targetTemperatureUnit: TargetTemperatureUnit;
  numberFormat?: NumberFormat;
  convertAmount: (match: CurrencyMatch) => number | null;
  scanRoots?: readonly Node[];
  currencyDomMatches?: readonly CurrencyDomMatch[];
};

const HIDDEN_PRICE_SELECTOR = SCREEN_READER_ONLY_SELECTOR;
const UNSAFE_INTERACTIVE_CONTROL_SELECTOR = [
  "input",
  "select",
  "textarea",
  "option",
  '[contenteditable="true"]',
].join(", ");
const MAX_BADGE_VERTICAL_DISTANCE = 12;
const UNIT_EXCLUDED_SELECTOR = [
  ".a-price",
  "script",
  "style",
  "code",
  "pre",
  "input",
  "textarea",
  "select",
  "option",
  '[contenteditable="true"]',
  "[data-ehinium-badge]",
  "[data-ehinium-converted]",
  "[data-ehinium-ignore]",
].join(", ");

function formatTooltip(source: string, converted: string): string {
  return `${source} → ${converted}`;
}

/** `combine`: the element collects several conversions (clipped prices of one tile). */
function registerHoverConversion(
  anchor: HTMLElement,
  identity: string,
  content: string,
  details: Omit<Parameters<typeof debugLog>[0], "type">,
  source: ConversionSource,
  combine = false
): boolean {
  if (!registerHoverConversionTarget(anchor, content, identity, combine, { node: source.nodes[0]?.node, element: source.element, isCurrent: () => isStillStated(source) })) {
    debugLog({
      type: "skip:hover-duplicate",
      ...details,
    });
    return false;
  }

  debugLog({
    type: "render:hover-conversion",
    ...details,
  });
  return true;
}

function getBadgeKey(match: CurrencyMatch, targetCurrency: string): BadgeKey {
  return {
    sourceCurrency: match.currency,
    targetCurrency,
    amount: match.amount,
  };
}

function shouldSkipNode(node: Text): boolean {
  const parent = node.parentElement;

  return (
    !parent ||
    isInsideExcludedContent(parent) ||
    parent.closest(HIDDEN_PRICE_SELECTOR) !== null ||
    parent.closest(UNSAFE_INTERACTIVE_CONTROL_SELECTOR) !== null
  );
}

export function getCurrencyTextNodeRenderSkipReason(node: Text): string | null {
  if (shouldSkipNode(node)) {
    return "Text node is inside renderer-excluded or hidden content";
  }

  if (!node.textContent) {
    return "Text node has no content";
  }

  const selection = selectPriceAnchor([node], node.textContent ?? "");
  if (!selection.anchor) {
    const rejectedRule = selection.candidates.at(-1)?.rejectedRule ?? "unknown-rule";
    return `No safe price anchor was found: ${rejectedRule}`;
  }

  return null;
}

export function getCurrencyPlacementSkipReason(
  anchor: HTMLElement,
  badgeVisibility: BadgeVisibility
): string | null {
  if (badgeVisibility === "always" && !isSafeBadgePlacement(anchor)) {
    return "Price anchor is not safe for badge placement";
  }

  return null;
}

function getUnitBadgeKey(
  match: UnitMatch,
  targetUnit: UnitCode,
  convertedAmounts: readonly number[]
): UnitBadgeKey {
  return {
    sourceUnit: match.unit,
    targetUnit,
    amount: match.amount,
    convertedAmount: convertedAmounts[0],
    ...(match.dimensions ? { dimensions: match.dimensions } : {}),
    ...(match.range ? { range: match.range } : {}),
  };
}

// Within this tolerance a stated metric value is the same measurement rounded.
const EQUIVALENT_MEASUREMENT_TOLERANCE = 0.03;

/**
 * True when the same text already gives the measurement in the target system,
 * as in `138 cm (55 inch)` or `1/4” (6.35 mm)`; a badge would only repeat it.
 */
function hasEquivalentMeasurement(
  matches: readonly UnitMatch[],
  match: UnitMatch,
  targetUnit: UnitCode,
  convertedAmounts: readonly number[]
): boolean {
  return matches.some((other) => {
    if (other === match || other.category !== match.category || other.unit === match.unit) return false;
    // "6 ft (72 in)" states it twice in the same system; a metric reader still needs a badge.
    if (unitSystemOf(other.unit) !== unitSystemOf(targetUnit)) return false;
    const otherAmounts = unitMatchAmounts(other).amounts;
    if (otherAmounts.length !== convertedAmounts.length) return false;
    return otherAmounts.every((amount, index) => {
      const inTarget = convertUnit(amount, other.unit, targetUnit);
      const expected = convertedAmounts[index];
      return inTarget !== null && expected !== 0 &&
        Math.abs(inTarget - expected) / Math.abs(expected) <= EQUIVALENT_MEASUREMENT_TOLERANCE;
    });
  });
}

function normalizeDisplayText(value: string): string {
  return value.trim().replace(/\s+/gu, " ").toLocaleLowerCase();
}

function shouldSkipUnitNode(node: Text): boolean {
  const parent = node.parentElement;

  return (
    !parent ||
    isInsideExcludedContent(parent) ||
    parent.closest(UNIT_EXCLUDED_SELECTOR) !== null ||
    parent.closest(UNSAFE_INTERACTIVE_CONTROL_SELECTOR) !== null
  );
}

export function isSafeBadgePlacement(anchor: HTMLElement): boolean {
  const rect = anchor.getBoundingClientRect();
  const style = getComputedStyle(anchor);

  return (
    anchor.isConnected &&
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.visibility !== "collapse" &&
    Number(style.opacity || "1") > 0 &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function getCandidateRevalidationReason(
  candidate: CurrencyDomMatch,
  targetCurrency: string
): string | null {
  const { match, renderingAnchor: anchor } = candidate;
  const currentInput = [...new Set(candidate.fragmentMap.map((fragment) => fragment.node))]
    .map((node) => node.textContent ?? "")
    .join("");
  if (!candidate.sourceNodes.every((node) => node.isConnected)) return "disconnected-source";
  if (!anchor.isConnected) return "disconnected-candidate";
  if (!candidate.sourceNodes.every((node) => anchor.contains(node))) return "source-not-contained";
  if (currentInput !== candidate.parserInput) return "source-text-changed";
  if (match.start < 0 || match.end > currentInput.length || match.start >= match.end) return "source-range-invalid";
  if (currentInput.slice(match.start, match.end) !== match.raw) return "source-range-invalid";
  if (!targetCurrency) return "target-currency-changed";
  const safetyInput = candidate.scanKind === "direct"
    ? candidate.parserInput
    : candidate.sourceNodes.map((node) => node.textContent ?? "").join("");
  const safety = evaluateAnchorSafety(
    anchor,
    candidate.sourceNodes,
    safetyInput,
    candidate.scanKind === "direct" ? match : undefined,
    0
  );
  if (!safety.safe) return safety.rejectedRule ?? "unsafe-anchor";
  const fullscreen = document.fullscreenElement;
  if (fullscreen && !fullscreen.contains(anchor)) return "outside-fullscreen-element";
  return null;
}

function getVerticalDistance(
  anchorRect: DOMRect,
  badgeRect: DOMRect
): number {
  if (badgeRect.bottom < anchorRect.top) {
    return anchorRect.top - badgeRect.bottom;
  }

  if (badgeRect.top > anchorRect.bottom) {
    return badgeRect.top - anchorRect.bottom;
  }

  return 0;
}

function isBadgeNearby(anchor: HTMLElement, badge: HTMLElement): boolean {
  const verticalDistance = getVerticalDistance(
    anchor.getBoundingClientRect(),
    badge.getBoundingClientRect()
  );

  return verticalDistance <= MAX_BADGE_VERTICAL_DISTANCE;
}

/**
 * "clipped": no nearby place shows the badge (a fixed-size swatch tile); it is
 * removed and the conversion belongs on `hoverTarget`, the box that cut it off.
 */
type BadgePlacementResult =
  | { status: "placed"; escaped: boolean }
  | { status: "too-far" }
  | { status: "clipped"; hoverTarget: HTMLElement };

/**
 * Moves a clipped badge out of its box, then keeps it only when it still sits
 * next to the price (or next to the box it was moved after). `source` is what
 * the badge converts, never an element that holds the badge itself.
 */
function settleBadgePlacement(anchor: HTMLElement, badge: HTMLElement, source: BadgeSource): BadgePlacementResult {
  const { escapedAfter, clipped, clippedBy } = escapeClippedBadge(badge, source, anchor);
  if (clipped) {
    removeBadges(badge);
    return { status: "clipped", hoverTarget: clippedBy instanceof HTMLElement ? clippedBy : anchor };
  }
  const reference = escapedAfter instanceof HTMLElement ? escapedAfter : anchor;

  if (isBadgeNearby(reference, badge)) {
    if (escapedAfter) refreshBadgeColorContext(badge, anchor);
    return { status: "placed", escaped: escapedAfter !== null };
  }

  removeBadges(badge);
  return { status: "too-far" };
}

type PendingPlacement = {
  badge: HTMLElement;
  anchor: HTMLElement;
  source: BadgeSource;
  /** The element whose colours the badge takes where it was inserted. */
  colorSource: HTMLElement;
  /** A badge inserted after the text itself, after the node's earlier badges. */
  textNode?: Text;
  /** The text whose next badge follows this one once it is placed. */
  chainNode?: Text;
  settled: (result: BadgePlacementResult) => void;
};

type PendingCurrencySource = { priceCandidate: PriceCandidate; badge: HTMLElement };

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

/** Both amounts a price is matched by: its candidate's and its parsed match's. */
function rateKeys(priceCandidate: PriceCandidate): Set<string> {
  const { match } = priceCandidate.domMatch;
  return new Set([
    `${priceCandidate.sourceCurrency}|${priceCandidate.amount}`,
    `${match.currency}|${match.amount}`,
  ]);
}

/**
 * Prices whose badges wait to be placed. A placed badge records its price, and
 * the duplicate checks of a later price read those records: the canonical
 * source (same key, or same amount in the same context), the text lineage
 * (same amount, badge among the wrappers of the price's text), the owner
 * position (same anchor) and the records of its text node. A later price those
 * checks could match waits for the pending badges to settle first.
 */
class PendingCurrencySources {
  private canonicalKeys = new Set<string>();
  private byRate = new Map<string, PendingCurrencySource[]>();
  private byAnchor = new Map<HTMLElement, CurrencyDomMatch[]>();
  private byNode = new Map<Text, CurrencyDomMatch[]>();

  add(priceCandidate: PriceCandidate, badge: HTMLElement): void {
    const candidate = priceCandidate.domMatch;
    this.canonicalKeys.add(priceCandidate.canonicalKey);
    for (const key of rateKeys(priceCandidate)) pushTo(this.byRate, key, { priceCandidate, badge });
    pushTo(this.byAnchor, candidate.renderingAnchor, candidate);
    pushTo(this.byNode, candidate.sourceNodes[0], candidate);
  }

  affects(priceCandidate: PriceCandidate): boolean {
    const candidate = priceCandidate.domMatch;
    if (this.canonicalKeys.has(priceCandidate.canonicalKey)) return true;
    for (const key of rateKeys(priceCandidate)) {
      if (this.byRate.get(key)?.some(({ priceCandidate: other, badge }) =>
        (other.stableContext === priceCandidate.stableContext && other.localContextHash === priceCandidate.localContextHash) ||
        other.domMatch.sourceNodes[0] === candidate.sourceNodes[0] ||
        candidate.sourceNodes.some((node) => badge.parentElement?.contains(node))
      )) return true;
    }
    // Another price of the same text ("$40 to $50") sits at a position of its own.
    if (this.byAnchor.get(candidate.renderingAnchor)?.some((other) =>
      other.parserInput !== candidate.parserInput || other.match.start === candidate.match.start
    )) return true;
    // Records of the same text node under another text version are stale to it.
    return this.byNode.get(candidate.sourceNodes[0])?.some((other) => other.parserInput !== candidate.parserInput) ?? false;
  }

  clear(): void {
    this.canonicalKeys.clear();
    this.byRate.clear();
    this.byAnchor.clear();
    this.byNode.clear();
  }
}

/**
 * Badges of one render pass are inserted first and measured afterwards, all
 * against one layout: a layout read right after each insertion would force a
 * new synchronous layout of the page per badge. Placements then settle in
 * insertion order. A badge that moves (an escape) or goes away makes the
 * badges after it measure again, as each did after the ones before it settled.
 */
class PlacementBatch {
  private pending: PendingPlacement[] = [];
  /** Per text node: its latest badge, placed or still pending. */
  private latestByNode = new Map<Text, HTMLElement>();
  /** Per text node: its latest placed badge, which the next one follows. */
  private placedByNode = new Map<Text, HTMLElement>();

  /** `start` and `end` locate the match in the node's text. */
  insertText(
    node: Text,
    anchor: HTMLElement,
    badge: HTMLElement,
    match: { start: number; end: number },
    settled: PendingPlacement["settled"]
  ): void {
    insertBadgeAfterTextNode(node, badge, this.latestByNode.get(node), false);
    this.add({
      badge, anchor, source: { node, ...match }, colorSource: node.parentElement ?? anchor,
      textNode: node, chainNode: node, settled,
    });
  }

  /** Inserts after a currency icon that follows the number, still measured against the price. */
  insertAfterElement(
    element: HTMLElement,
    anchor: HTMLElement,
    badge: HTMLElement,
    chainNode: Text | undefined,
    settled: PendingPlacement["settled"]
  ): void {
    insertBadgeAfter(element, badge, false);
    this.add({ badge, anchor, source: element, colorSource: element, chainNode, settled });
  }

  insertGrouped(
    anchor: HTMLElement,
    badge: HTMLElement,
    chainNode: Text | undefined,
    settled: PendingPlacement["settled"]
  ): void {
    insertBadgeAfter(anchor, badge, false);
    this.add({ badge, anchor, source: anchor, colorSource: anchor, chainNode, settled });
  }

  private add(entry: PendingPlacement): void {
    if (entry.chainNode) this.latestByNode.set(entry.chainNode, entry.badge);
    this.pending.push(entry);
  }

  hasPending(node: Text): boolean {
    return this.latestByNode.get(node) !== this.placedByNode.get(node);
  }

  /** A badge from an earlier pass: it follows the ones before it in its text, and the next one follows it. */
  keep(node: Text, badge: HTMLElement): void {
    const previous = this.placedByNode.get(node);
    if (previous && previous !== badge && previous.parentNode === badge.parentNode &&
        previous.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_PRECEDING) previous.after(badge);
    // The page split the text: a price after the split gets its badge before this one.
    if (!previous && badge.parentNode === node.parentNode) {
      for (let next = node.nextSibling; next && next !== badge; next = next.nextSibling) {
        if (!(next instanceof Text) || !/\p{Nd}/u.test(next.data)) continue;
        node.after(badge);
        break;
      }
    }
    this.latestByNode.set(node, badge);
    this.placedByNode.set(node, badge);
  }

  settle(): void {
    const pending = this.pending;
    if (pending.length === 0) return;
    this.pending = [];
    // Reads only, against the layout that holds every new badge.
    const colors = pending.map((entry) => readBadgeColorContext(entry.badge, entry.colorSource));
    const clipped = pending.map((entry) => isBadgeClipped(entry.badge, entry.source, entry.anchor));
    const nearby = pending.map((entry, index) => !clipped[index] && isBadgeNearby(entry.anchor, entry.badge));
    pending.forEach((entry, index) => applyBadgeColorContext(entry.badge, colors[index]));

    let layoutChanged = false;
    for (const [index, entry] of pending.entries()) {
      const { badge, anchor, source, textNode } = entry;
      // The badge before it in the same text moved or went away: it follows the
      // node's latest placed badge, as when it was inserted after that one settled.
      const previous = textNode ? this.placedByNode.get(textNode) : undefined;
      if (textNode && !isBadgeAfterTextNode(textNode, badge, previous)) {
        moveBadgeAfterTextNode(textNode, badge, previous);
        layoutChanged = true;
      }
      let result: BadgePlacementResult;
      if (layoutChanged || clipped[index]) {
        result = settleBadgePlacement(anchor, badge, source);
      } else if (nearby[index]) {
        result = { status: "placed", escaped: false };
      } else {
        removeBadges(badge);
        result = { status: "too-far" };
      }
      if (result.status !== "placed" || result.escaped) layoutChanged = true;
      if (entry.chainNode && result.status === "placed") this.placedByNode.set(entry.chainNode, badge);
      entry.settled(result);
    }
    this.latestByNode = new Map(this.placedByNode);
  }
}

/**
 * Removes the badges of measurements that the page has replaced, and returns
 * the other texts that relied on one of them: equal measurements share a badge.
 */
function dropReplacedUnitBadges(scanned: ReadonlySet<Text>): Text[] {
  const dropped = new Map<HTMLElement, Set<string>>();
  for (const { badge, element, value } of findOutdatedBadges()) {
    if (!("raw" in value)) continue;
    removeBadges(badge);
    const container = getPriceContainer(element);
    dropped.set(container, (dropped.get(container) ?? new Set()).add(value.raw));
  }

  const relying: Text[] = [];
  for (const [container, raws] of dropped) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      if (!scanned.has(text) && parseUnits(text.data).some((match) => raws.has(match.raw))) relying.push(text);
    }
  }
  return relying;
}

function isUnitBadge(node: Node | null): node is HTMLElement {
  return node instanceof HTMLElement && "raw" in (getBadgeSource(node)?.value ?? {});
}

/** Recorded with the element that holds the whole price. */
function describePriceSource({ sourceNodes, sourceElement, currencyMarker, match }: CurrencyDomMatch): ConversionSource {
  let element = sourceElement;
  const parts = currencyMarker ? [...sourceNodes, currencyMarker] : sourceNodes;
  while (element.parentElement && !parts.every((part) => element.contains(part))) element = element.parentElement;
  return describeSource(
    groupedPriceAround(element)?.anchor ?? element,
    { currency: match.currency, amount: match.amount },
    sourceNodes
  );
}

function renderUnitConversions(
  textNodes: readonly Text[],
  options: Pick<
    RenderConversionOptions,
    | "badgeStyle"
    | "badgeVisibility"
    | "unitSystem"
    | "targetLengthUnit"
    | "targetWeightUnit"
    | "targetTemperatureUnit"
  >
): number {
  let renderedCount = 0;
  // Parse everything and check every anchor before the first badge goes in:
  // a layout read after an insertion forces a new synchronous layout of the page.
  const work: { node: Text; anchor: HTMLElement; matches: UnitMatch[] }[] = [];
  const collect = (node: Text) => {
    if (shouldSkipUnitNode(node)) {
      return;
    }
    const text = node.textContent;
    const anchor = node.parentElement;
    if (!text || !anchor) {
      return;
    }
    const matches = parseUnits(text);
    if (matches.length > 0) work.push({ node, anchor, matches });
  };
  textNodes.forEach(collect);
  dropReplacedUnitBadges(new Set(textNodes)).forEach(collect);
  const safeAnchors = new Map<HTMLElement, boolean>();
  if (options.badgeVisibility === "always") {
    for (const { anchor } of work) {
      if (!safeAnchors.has(anchor)) safeAnchors.set(anchor, isSafeBadgePlacement(anchor));
    }
  }

  const placements = new PlacementBatch();
  // A pending badge counts as present for `findBadge` only once it is placed.
  const pendingKeys = new Set<string>();
  for (const { node, anchor, matches } of work) {
    if (options.badgeVisibility === "always" && !safeAnchors.get(anchor)) {
      // A hidden tab or variant gets its badges when the page reveals it.
      if (anchor.isConnected) rememberHiddenContent(anchor);
      continue;
    }

    // Where each measurement sits in the text, to tell whether a box hides it.
    const text = node.textContent ?? "";
    let searchFrom = 0;
    const positions = matches.map((match) => {
      const start = text.indexOf(match.raw, searchFrom);
      if (start < 0) return { start: 0, end: text.length };
      searchFrom = start + match.raw.length;
      return { start, end: searchFrom };
    });

    for (const [index, match] of matches.entries()) {
      debugLog({
        type: "match:unit",
        sourceUnit: match.unit,
        amount: match.amount,
        text: match.raw,
      });

      const preferredTarget =
        match.category === "length"
          ? options.targetLengthUnit
          : match.category === "weight"
            ? options.targetWeightUnit
            : match.category === "temperature"
              ? options.targetTemperatureUnit
              : "auto";
      const targetUnit = resolveTargetUnit(
        match.unit,
        options.unitSystem,
        preferredTarget
      );

      if (!targetUnit || targetUnit === match.unit) {
        continue;
      }

      const { amounts: sourceAmounts, joiner } = unitMatchAmounts(match);
      const convertedAmounts = sourceAmounts.map((amount) =>
        convertUnit(amount, match.unit, targetUnit)
      );

      if (
        convertedAmounts.some((amount) => amount === null || !Number.isFinite(amount))
      ) {
        continue;
      }

      if (hasEquivalentMeasurement(matches, match, targetUnit, convertedAmounts as number[])) {
        debugLog({
          type: "skip:unit-duplicate",
          sourceUnit: match.unit,
          targetUnit,
          amount: match.amount,
          text: match.raw,
          reason: "The text already states this measurement in the target system",
        });
        continue;
      }

      const formattedAmount = formatConvertedUnit(convertedAmounts as number[], targetUnit, joiner);

      if (normalizeDisplayText(formattedAmount) === normalizeDisplayText(match.raw)) {
        continue;
      }

      const badgeKey = getUnitBadgeKey(match, targetUnit, convertedAmounts as number[]);
      const formattedTooltip = formatTooltip(
        formatSourceUnit(sourceAmounts, match.unit, joiner),
        formattedAmount
      );

      if (options.badgeVisibility === "hover") {
        if (
          registerHoverConversion(
            anchor,
            serializeBadgeKey(badgeKey),
            formattedTooltip,
            {
              sourceUnit: match.unit,
              targetUnit,
              amount: match.amount,
              formatted: formattedAmount,
              text: match.raw,
            }, describeSource(anchor, { raw: match.raw }, [node])
          )
        ) {
          renderedCount++;
        }
        continue;
      }

      const serializedKey = serializeBadgeKey(badgeKey);
      if (pendingKeys.has(serializedKey)) {
        placements.settle();
        pendingKeys.clear();
      }
      const existing = findBadge(anchor, badgeKey);
      if (existing) {
        // Later badges of the same text follow it.
        if (getBadgeSource(existing)?.nodes[0]?.node === node) {
          if (placements.hasPending(node)) {
            placements.settle();
            pendingKeys.clear();
          }
          placements.keep(node, existing);
        }
        debugLog({
          type: "skip:unit-duplicate",
          sourceUnit: match.unit,
          targetUnit,
          amount: match.amount,
          text: match.raw,
        });
        continue;
      }

      const badge = createBadge(
        formattedAmount,
        formattedTooltip,
        options.badgeStyle
      );

      markBadge(badge, badgeKey);
      pendingKeys.add(serializedKey);
      placements.insertText(node, anchor, badge, positions[index], (placement) => {
        if (placement.status === "clipped") {
          // No room beside it (a fixed-size tile): the conversion shows on hover instead.
          if (registerHoverConversion(placement.hoverTarget, serializedKey, formattedTooltip, {
            sourceUnit: match.unit,
            targetUnit,
            amount: match.amount,
            formatted: formattedAmount,
            text: match.raw,
          }, describeSource(anchor, { raw: match.raw }, [node]), true)) {
            renderedCount++;
          }
          return;
        }
        if (placement.status !== "placed") {
          return;
        }
        registerBadgeVisibility(badge, anchor, anchor);
        registerStandaloneBadgeHost(
          badge,
          node,
          `unit|${serializedKey}`,
          anchor
        );
        // The registry may have kept an equal badge instead of this one.
        if (badge.isConnected) recordBadgeSource(badge, describeSource(anchor, { raw: match.raw }, [node]));

        debugLog({
          type: "render:unit-badge",
          sourceUnit: match.unit,
          targetUnit,
          amount: match.amount,
          formatted: formattedAmount,
          text: match.raw,
        });
        renderedCount++;
      });
    }
  }
  placements.settle();

  return renderedCount;
}

export function renderConversions(
  textNodes: Iterable<Text>,
  options: RenderConversionOptions
): number {
  // Containers shared by many prices are read once per pass, not once per price.
  return withSourceTextMemo(() => renderConversionsPass(textNodes, options));
}

function renderConversionsPass(
  textNodes: Iterable<Text>,
  options: RenderConversionOptions
): number {
  if (!options.enabled) {
    return 0;
  }

  reconcileBadgeHosts(document);
  reconcileRemovedBadgeHosts();

  const nodes = [...new Set(textNodes)];
  let renderedCount = 0;
  const shouldRenderCurrencies =
    options.renderCurrencies ?? options.converterMode !== "units";
  const shouldRenderUnits =
    options.renderUnits ?? options.converterMode !== "currencies";
  latestCurrencyRenderAccounting = {
    convertedCandidates: 0,
    rendererRejectedCandidates: 0,
  };

  if (shouldRenderCurrencies) {
    const groupedPrices = options.scanRoots
      ? detectGroupedPricesInRoots(options.scanRoots)
      : detectGroupedPricesForTextNodes(nodes);
    const groupedPriceAnchors = new Set(groupedPrices.map((match) => match.anchor));
    const groupedCandidates: CurrencyDomMatch[] = [];

    for (const grouped of groupedPrices) {
      const sourceCollection = collectSourceTextFragments(grouped.anchor);
      const sourceNodes = sourceCollection.fragments.map((fragment) => fragment.node);
      if (sourceNodes.length === 0) continue;
      const parsedSourceMatch = parseCurrencies(sourceCollection.input).find((parsed) =>
        parsed.currency === grouped.currency && Math.abs(parsed.amount - grouped.amount) < 1e-9
      );
      const raw = parsedSourceMatch?.raw ?? `${grouped.currency} ${grouped.amount}`;
      groupedCandidates.push({
        parserInput: sourceCollection.input,
        match: parsedSourceMatch ?? {
          raw,
          amount: grouped.amount,
          currency: grouped.currency,
          start: -1,
          end: -1,
          tokenType: "iso",
          confidence: 1,
        },
        fragmentMap: sourceCollection.fragments,
        sourceNodes,
        sourceElement: grouped.anchor,
        renderingAnchor: grouped.anchor,
        scanKind: "combined-inline",
        directNodeParserSucceeded: false,
        localCombinedScanAttempted: true,
        excludedExtensionFragmentCount: sourceCollection.excludedExtensionFragmentCount,
        combinedTextContainsExtensionUi: false,
      });
    }

    const eligibleCurrencyNodes = nodes.filter((node) => {
      const groupedAncestor = node.parentElement?.closest<HTMLElement>(".a-price");
      return !groupedAncestor || !groupedPriceAnchors.has(groupedAncestor);
    });
    const discoveryRoots = options.scanRoots ?? eligibleCurrencyNodes;
    const discoveredDomMatches = [
      ...groupedCandidates,
      ...(options.currencyDomMatches ?? discoverCurrencyMatchesInRoots(discoveryRoots, {
        candidateNodes: eligibleCurrencyNodes,
      }).matches),
    ];
    const discoveredCandidates = PERF_DIAGNOSTICS_ENABLED
      ? measureSync("candidate-discovery", () => discoverPriceCandidates(discoveredDomMatches, options.targetCurrency, groupedPriceAnchors))
      : discoverPriceCandidates(discoveredDomMatches, options.targetCurrency, groupedPriceAnchors);
    const canonicalCandidates = PERF_DIAGNOSTICS_ENABLED
      ? measureSync("canonicalization", () => canonicalizePriceCandidates(discoveredCandidates))
      : canonicalizePriceCandidates(discoveredCandidates);
    if (PERF_DIAGNOSTICS_ENABLED) {
      incrementPerfCounter("canonicalCandidates", canonicalCandidates.length);
      incrementPerfCounter("candidatesDiscardedAsDuplicates", Math.max(0, discoveredCandidates.length - canonicalCandidates.length));
    }
    beginVisualSourceReconciliationBatch();
    const placements = new PlacementBatch();
    const pendingSources = new PendingCurrencySources();
    const settlePlacements = () => {
      placements.settle();
      pendingSources.clear();
    };
    const keepBadge = (candidate: CurrencyDomMatch, badge: HTMLElement) => {
      // Equal prices of one element share a badge: it stays with the text it converts.
      const source = getBadgeSource(badge);
      const ownText = source?.nodes[0]?.node;
      if (source && ownText && !candidate.sourceNodes.includes(ownText) &&
          source.element.contains(ownText) && isStillStated(source)) return;
      recordBadgeSource(badge, describePriceSource(candidate));
      if (candidate.scanKind !== "direct") return;
      if (placements.hasPending(candidate.sourceNodes[0])) settlePlacements();
      placements.keep(candidate.sourceNodes[0], badge);
      // Measurements of the same text come after its prices.
      for (let before; isUnitBadge(before = badge.previousSibling);) badge.after(before);
    };
    // Layout reads for every candidate happen before the first badge goes in:
    // a read after an insertion forces a new synchronous layout of the page.
    // Badges live in shadow roots and add no text, so the answers are unchanged.
    const placementSkipReasons = new Map(canonicalCandidates.map((priceCandidate) => [
      priceCandidate,
      priceCandidate.domMatch.match.amount === 0
        ? null
        : getCurrencyPlacementSkipReason(priceCandidate.domMatch.renderingAnchor, options.badgeVisibility),
    ]));
    const revalidationReasons = new Map(canonicalCandidates.map((priceCandidate) => [
      priceCandidate,
      priceCandidate.discoveryMode === "aggregate-fallback" || priceCandidate.domMatch.match.amount === 0
        ? null
        : getCandidateRevalidationReason(priceCandidate.domMatch, options.targetCurrency),
    ]));

    for (const priceCandidate of canonicalCandidates) {
      const candidate = priceCandidate.domMatch;
      const { match } = candidate;
      const anchor = candidate.renderingAnchor;
      const aggregateFallback = priceCandidate.discoveryMode === "aggregate-fallback";
      // "Pay $0.00" and free shipping need no conversion.
      if (match.amount === 0) continue;
      debugLog({
        type: aggregateFallback ? "match:grouped" : "match:text",
        sourceCurrency: match.currency,
        targetCurrency: options.targetCurrency,
        amount: match.amount,
        text: match.raw,
      });

      if (match.currency === options.targetCurrency) {
        debugLog({
          type: "skip:same-currency",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
        });
        continue;
      }

      // The checks below read what placed badges record about their price.
      if (pendingSources.affects(priceCandidate)) settlePlacements();
      const canonicalBadge = reconcileCanonicalVisualSource(priceCandidate);
      const duplicateDecision = getDuplicateDecision(
        candidate,
        options.targetCurrency
      );

      if (canonicalBadge?.isConnected) {
        if (!duplicateDecision.duplicate) {
          recordProcessedMatch(
            candidate,
            options.targetCurrency,
            canonicalBadge,
            duplicateDecision,
            false
          );
        }
        keepBadge(candidate, canonicalBadge);
        registerBadgeVisibility(canonicalBadge, candidate.sourceElement, anchor);
        debugLog({
          type: "skip:duplicate",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
          reason: "Existing canonical badge reused",
        });
        continue;
      }

      if (duplicateDecision.duplicate) {
        if (duplicateDecision.existingBadge?.isConnected) {
          registerCanonicalVisualSource(priceCandidate, duplicateDecision.existingBadge);
          keepBadge(candidate, duplicateDecision.existingBadge);
          registerBadgeVisibility(duplicateDecision.existingBadge, candidate.sourceElement, anchor);
        }
        debugLog({
          type: "skip:duplicate",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
          reason: duplicateDecision.reason,
        });
        continue;
      }

      const placementSkipReason = placementSkipReasons.get(priceCandidate) ?? null;
      if (placementSkipReason) {
        latestCurrencyRenderAccounting.rendererRejectedCandidates++;
        debugLog({
          type: "skip:unsafe-placement",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
          reason: placementSkipReason,
        });
        continue;
      }
      const convertedAmount = options.convertAmount(match);

      if (convertedAmount === null || !Number.isFinite(convertedAmount)) {
        debugLog({
          type: "error",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
          reason: "Text price conversion returned an invalid amount",
        });
        continue;
      }
      latestCurrencyRenderAccounting.convertedCandidates++;

      const formattedAmount = formatConvertedCurrency(
        convertedAmount,
        options.targetCurrency
      );
      const formattedTooltip = formatTooltip(
        formatSourceCurrency(match.amount, match.currency),
        formattedAmount
      );

      const revalidationReason = revalidationReasons.get(priceCandidate) ?? null;
      if (revalidationReason) {
        latestCurrencyRenderAccounting.rendererRejectedCandidates++;
        debugLog({
          type: "skip:unsafe-placement",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          text: match.raw,
          reason: `Stale render attempt discarded: ${revalidationReason}`,
        });
        continue;
      }

      if (options.badgeVisibility === "hover") {
        if (
          registerHoverConversion(
            anchor,
            duplicateDecision.processedMatchKey,
            formattedTooltip,
            {
              sourceCurrency: match.currency,
              targetCurrency: options.targetCurrency,
              amount: match.amount,
              formatted: formattedAmount,
              text: match.raw,
            }, describePriceSource(candidate)
          )
        ) {
          renderedCount++;
        }
        continue;
      }

      const badgeKey = getBadgeKey(match, options.targetCurrency);
      const badge = createBadge(
        formatBadgeCurrency(convertedAmount, options.targetCurrency, options.numberFormat),
        formattedTooltip,
        options.badgeStyle,
        formattedAmount
      );

      markBadge(badge, badgeKey);
      const sourceNode = candidate.sourceNodes[0];
      const settled = (placement: BadgePlacementResult): void => {
        if (placement.status === "clipped") {
          // No room beside the price (a fixed-size swatch tile): the conversion shows on hover.
          if (registerHoverConversion(placement.hoverTarget, duplicateDecision.processedMatchKey, formattedTooltip, {
            sourceCurrency: match.currency,
            targetCurrency: options.targetCurrency,
            amount: match.amount,
            formatted: formattedAmount,
            text: match.raw,
          }, describePriceSource(candidate), true)) {
            renderedCount++;
          }
          return;
        }
        if (placement.status !== "placed") {
          latestCurrencyRenderAccounting.rendererRejectedCandidates++;
          debugLog({
            type: "skip:unsafe-placement",
            sourceCurrency: match.currency,
            targetCurrency: options.targetCurrency,
            amount: match.amount,
            formatted: formattedAmount,
            text: match.raw,
            reason: "Text price badge was too far from its anchor",
          });
          return;
        }

        recordProcessedMatch(
          candidate,
          options.targetCurrency,
          badge,
          duplicateDecision
        );
        // Supplemental grouped matches can originate in aria-hidden visual
        // fragments while their validated rendering anchor is visible.
        registerBadgeVisibility(badge, anchor, anchor);
        registerCanonicalVisualSource(priceCandidate, badge);
        recordBadgeSource(badge, describePriceSource(candidate));

        debugLog({
          type: "render:badge",
          sourceCurrency: match.currency,
          targetCurrency: options.targetCurrency,
          amount: match.amount,
          formatted: formattedAmount,
          text: match.raw,
        });
        renderedCount++;
      };
      // Several prices in one text node ("$40 to $50") keep their source order.
      const chainNode = candidate.scanKind === "direct" ? sourceNode : undefined;
      if (!aggregateFallback && candidate.scanKind === "direct") {
        placements.insertText(sourceNode, anchor, badge, match, settled);
      } else if (candidate.placementAfter) {
        placements.insertAfterElement(candidate.placementAfter, anchor, badge, chainNode, settled);
      } else {
        placements.insertGrouped(anchor, badge, chainNode, settled);
      }
      pendingSources.add(priceCandidate, badge);
    }
    settlePlacements();
  }

  if (shouldRenderUnits) {
    renderedCount += renderUnitConversions(nodes, options);
  }

  return renderedCount;
}

export function resetRenderedConversions(root: ParentNode): void {
  clearVisualSourceRegistry(root);
  clearBadgeVisibilityRecords(root);
  removeBadges(root);
  if (root === document) {
    for (const shadowRoot of getKnownShadowRoots()) removeBadges(shadowRoot);
    clearBadgeHostRegistry();
    clearBadgeSources();
  }
  clearHoverTargets();
}
