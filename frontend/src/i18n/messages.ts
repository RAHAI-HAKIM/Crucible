import { ar } from './locales/ar';
import { en } from './locales/en';
import { fr } from './locales/fr';
import type { LeafPaths, Locale, Dictionary } from './types';

/** English is the source locale; fr and ar are type-checked against its shape. */
export type MessageKey = LeafPaths<typeof en>;
export const messages: Record<Locale, Dictionary> = { en, fr, ar };
