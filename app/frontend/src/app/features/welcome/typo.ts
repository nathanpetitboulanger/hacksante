/** Typographic apostrophe for strings coming from seed data ("Maman d'Axel" → "Maman d’Axel"). */
export const typo = (text: string | null | undefined): string => (text ?? '').replace(/'/g, '’');
