import { narratedRoutes } from "./routes.mjs";
import { lineKey } from "./key.mjs";

const lines = new Map();
for (const { pages } of narratedRoutes()) {
  for (const page of pages) {
    for (const lang of ["ru", "en"]) {
      const text = page[lang];
      const key = lang + "/" + lineKey(text);
      if (lines.has(key) && lines.get(key).text !== text) throw Error("Speech key collision: " + key);
      lines.set(key, {key, lang, speaker: page.speaker, text});
    }
  }
}
process.stdout.write(JSON.stringify([...lines.values()]));
