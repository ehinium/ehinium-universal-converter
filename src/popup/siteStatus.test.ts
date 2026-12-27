import { strict as assert } from "node:assert";
import { normalizeSettings } from "../services/settings";
import { describeSite } from "./siteStatus";

const describe = (overrides: Parameters<typeof normalizeSettings>[0], hostname = "shop.example.com") =>
  describeSite(normalizeSettings(overrides), hostname);

assert.equal(describe({}), "Converting prices and units");
assert.equal(describe({ converterMode: "units" }), "Converting units only");
assert.equal(
  describe({ converterMode: "currencies", badgeVisibility: "hover" }),
  "Converting prices only, shown on hover"
);
assert.equal(describe({ blacklist: ["shop.example.com"] }), "Off on this site");
assert.equal(
  describe({ blacklist: ["example.com"] }),
  "Off by your rule for example.com. Turning it on removes that rule."
);
assert.equal(describe({ whitelist: ["amazon.com"] }), "Off. This site isn't on your allowed list.");
