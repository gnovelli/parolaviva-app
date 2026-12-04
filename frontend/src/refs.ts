export type ParsedRef = { sigla: string; cap: number; verse?: number };

// "Gv 3,16" → { sigla: "gv", cap: 3, verse: 16 }; "1 Cor 13" → { sigla: "1cor", cap: 13 }
export function parseRef(ref: string): ParsedRef | null {
  const m = /^(\d?\s?[A-Za-zÀ-ÿ]+)\s+(\d+)(?:,\s*(\d+))?/.exec(ref.trim());
  if (!m) return null;
  const parsed: ParsedRef = {
    sigla: m[1].toLowerCase().replace(/\s+/g, ""),
    cap: parseInt(m[2], 10),
  };
  if (m[3]) parsed.verse = parseInt(m[3], 10);
  return parsed;
}
