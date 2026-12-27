import { parseCurrencies } from "../utils/currencyParser";
import {
  formatSourceCurrency,
  formatSourceUnit,
} from "../utils/displayFormatting";
import { parseUnits } from "../utils/unitParser";

function isFullInputMatch(raw: string, input: string): boolean {
  return raw.trim() === input.trim();
}

/** Tidies a typed value. It stays as typed when the browser's number style would be read back as another amount. */
export function formatManualConversionInput(value: string): string {
  const currencyMatches = parseCurrencies(value).filter((match) =>
    isFullInputMatch(match.raw, value)
  );
  const unitMatches = parseUnits(value, { explicit: true }).filter((match) =>
    isFullInputMatch(match.raw, value)
  );

  if (currencyMatches.length + unitMatches.length !== 1) {
    return value;
  }

  const currencyMatch = currencyMatches[0];

  if (currencyMatch) {
    const formatted = formatSourceCurrency(currencyMatch.amount, currencyMatch.currency);
    return parseCurrencies(formatted)[0]?.amount === currencyMatch.amount ? formatted : value;
  }

  const [unitMatch] = unitMatches;
  const formatted = formatSourceUnit(unitMatch.amount, unitMatch.unit);
  return parseUnits(formatted, { explicit: true })[0]?.amount === unitMatch.amount ? formatted : value;
}

export async function copyManualConversion(value: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) {
      return false;
    }

    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
