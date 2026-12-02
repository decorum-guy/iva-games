import { scene } from "../story.js";
import { lineKey } from "./key.mjs";

const lines = new Map();
for (const route of ["cloth", "pole"]) {
  for (const ending of ["relay", "strike"]) {
    for (let chapter = 0; chapter < 8; chapter++) {
      const parts = chapter === 7 ? ["intro", "outro", "epilogue"] : ["intro", "outro"];
      for (const part of parts) {
        for (const page of scene(chapter, part, route, ending)) {
          for (const lang of ["ru", "en"]) {
            const text = page[lang];
            const key = lang + "/" + lineKey(text);
            if (lines.has(key) && lines.get(key).text !== text) throw Error("Speech key collision: " + key);
            lines.set(key, {key, lang, speaker: page.speaker, text});
          }
        }
      }
    }
  }
}
process.stdout.write(JSON.stringify([...lines.values()]));
