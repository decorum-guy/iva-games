import { ledgerPages } from "./ledger.js";
import { scene } from "./story.js";

export function campaignPages(chapter, stage, route, ending, entry) {
  if (stage === "ledger-record") return ledgerPages("record", entry);
  const pages = scene(chapter, stage, route, ending);
  if (chapter === 2 && stage === "outro") {
    return [...pages, ...ledgerPages("ask", null)];
  }
  if (!entry) return pages;
  if (chapter === 5 && stage === "outro") {
    return [...pages.slice(0, -1), ...ledgerPages("use", entry), pages.at(-1)];
  }
  if (stage === "epilogue") {
    return [...pages.slice(0, 2), ...ledgerPages("return", entry), ...pages.slice(2)];
  }
  return pages;
}
