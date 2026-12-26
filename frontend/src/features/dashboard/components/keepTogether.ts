/** Sampling terms stay with their number ("≥ Re 2", "AQL 1.0") instead of wrapping apart. */
export const keepTogether = (s: string) => s.replace(/(^|[^\p{L}])(Re|Ac|AQL) (?=\d)/gu, '$1$2\u00a0').replace(/([≥≤]) /g, '$1\u00a0');
