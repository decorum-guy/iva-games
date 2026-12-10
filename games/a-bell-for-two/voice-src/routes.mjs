import { campaignPages } from "../manuscript.js";

export function* narratedRoutes() {
  for (const entry of ["count", "depth"]) {
    for (const route of ["cloth", "pole"]) {
      for (const ending of ["relay", "strike"]) {
        const pages = [];
        for (let chapter = 0; chapter < 8; chapter++) {
          const parts = ["intro", "outro"];
          if (chapter === 2) parts.push("ledger-record");
          if (chapter === 7) parts.push("epilogue");
          for (const part of parts) {
            pages.push(...campaignPages(chapter, part, route, ending, entry));
          }
        }
        yield { entry, route, ending, pages };
      }
    }
  }
}
