import { mergeDraft, parseDomainList } from "./domainList";

function expectDomains(text: string, domains: string[], invalid: string[] = [], stored: string[] = []): void {
  const actual = JSON.stringify(parseDomainList(text, stored));
  const expected = JSON.stringify({ domains, invalid });
  if (actual !== expected) throw new Error(`${JSON.stringify(text)}: expected ${expected}, received ${actual}`);
}

expectDomains("", []);
expectDomains("amazon.com\nebay.co.uk\n", ["amazon.com", "ebay.co.uk"]);
expectDomains("https://www.Amazon.com/dp/B0?ref=x", ["www.amazon.com"]);
expectDomains("*.example.com\n.example.com\nexample.com.", ["example.com"]);
expectDomains("shop.example.com:8080, example.org; localhost:3000", ["shop.example.com", "example.org", "localhost"]);
expectDomains("bücher.example", ["xn--bcher-kva.example"]);
expectDomains("amaz\nexample.com", ["example.com"], ["amaz"]);
expectDomains("192.168.1.10", ["192.168.1.10"]);
expectDomains("intranet\nir\namaz", ["intranet", "ir"], ["amaz"], ["intranet", "ir"]);
expectDomains("exa%20mple.com http://", [], ["exa%20mple.com", "http://"]);
expectDomains("a.com، b.com؛c.com", ["a.com", "b.com", "c.com"], []);

function expectMerged(draft: string, shown: string[], next: string[], expected: string): void {
  const actual = mergeDraft(draft, shown, next);
  if (actual !== expected) throw new Error(`${JSON.stringify(draft)}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
}

expectMerged("a.com\n", ["a.com"], ["a.com", "b.com"], "a.com\nb.com\n");
expectMerged("", [], ["b.com"], "b.com\n");
expectMerged("a.com\nzaland", ["a.com"], ["a.com", "b.com"], "a.com\nb.com\nzaland");
expectMerged("a.com\nnew.com", ["a.com"], ["a.com", "b.com"], "a.com\nb.com\nnew.com");
expectMerged("a.com\nb.com", ["a.com", "b.com"], ["a.com"], "a.com");
expectMerged("b.com\n", ["b.com"], [], "");
expectMerged("a.com, b.com", ["a.com, b.com"], ["a.com, b.com", "c.com"], "a.com, b.com\nc.com");
expectMerged("a.com, typo\nnew.com", ["a.com, typo"], ["a.com, typo", "c.com"], "a.com, typo\nc.com\nnew.com");
