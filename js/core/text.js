const AR_DIGITS = /[٠-٩۰-۹]/g;
export const toAsciiDigits = s => String(s).replace(AR_DIGITS, d => (d.charCodeAt(0) & 0xf));
/** Folds case, Latin accents, Arabic harakat/tatweel and common Arabic letter variants. */
export function normalize(s) {
  return toAsciiDigits(s ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/ٱ/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
export const matches = (query, ...fields) => {
  const hay = normalize(fields.flat().filter(Boolean).join(' '));
  return normalize(query).split(' ').every(w => hay.includes(w));
};
export const splitTags = s => [...new Map(String(s ?? '').split(/[,،]/).map(x => x.trim()).filter(Boolean).map(x => [normalize(x), x])).values()];
