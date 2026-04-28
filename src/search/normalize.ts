// ł/Ł lack canonical NFD decomposition; replace before folding
const NONFOLD = /[Łł]/g;
const NONFOLD_MAP: Record<string, string> = { 'Ł': 'l', 'ł': 'l' };

const COMBINING_MARKS = /[̀-ͯ]/g;

export function normalizeText(text: string): string {
  return text
    .trim()
    .replace(NONFOLD, (c) => NONFOLD_MAP[c] ?? c)
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(/\s+/g, ' ');
}
