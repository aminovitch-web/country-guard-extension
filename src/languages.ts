export const languages = {
  ar: 'Arabic', zh: 'Chinese', en: 'English', fr: 'French', de: 'German',
  hi: 'Hindi', it: 'Italian', ja: 'Japanese', pt: 'Portuguese', ru: 'Russian',
  es: 'Spanish', tr: 'Turkish',
} as const;

export function searchLanguages(query: string) {
  const q = query.trim().toLowerCase();
  return Object.entries(languages)
    .filter(([code, name]) => code.includes(q) || name.toLowerCase().includes(q))
    .map(([code, name]) => ({code, name}));
}
