import { storage } from '@/lib/utils/storage';
import type { DefectCatalogue } from '../types';

/**
 * C3 (decision 35): the line, station and shift of a user's last routine report, so the next one can be logged in
 * five actions or fewer (spec §7.2 Usability). Stored per user id on this device only; another user never reads it.
 * Every value is checked against the catalogue the server sends for the user now (their sites and rights), so a
 * stale or foreign value is dropped instead of being used. The server still validates every report.
 */
export interface LastSelection {
  siteId: string;
  lineId: string;
  station: string;
  shiftId: string;
}

export type ValidSelection = Partial<Pick<LastSelection, 'lineId' | 'station' | 'shiftId'>>;

const key = (userId: string) => `defects.lastSelection.${userId}`;

export function saveLastSelection(userId: string, sel: LastSelection): void {
  if (!userId || !sel.siteId || !sel.lineId || !sel.station || !sel.shiftId) return;
  storage.set(key(userId), sel);
}

/** The remembered values still valid for this user, site and catalogue; empty when there is nothing usable. */
export function readLastSelection(userId: string | undefined, siteId: string | undefined, catalogue: DefectCatalogue): ValidSelection {
  if (!userId || !siteId) return {};
  const raw = storage.get<Partial<LastSelection> | null>(key(userId), null);
  if (!raw || typeof raw !== 'object' || raw.siteId !== siteId) return {};
  const out: ValidSelection = {};
  const line = typeof raw.lineId === 'string' ? catalogue.lines.find((l) => l.id === raw.lineId) : undefined;
  if (line) {
    out.lineId = line.id;
    if (typeof raw.station === 'string' && (catalogue.stations[line.id] ?? []).includes(raw.station)) out.station = raw.station;
  }
  const shift = typeof raw.shiftId === 'string' ? catalogue.shifts.find((s) => s.id === raw.shiftId) : undefined;
  // NF5 stage 2b: the remembered shift is a hint only, and only for the remembered line's own site (decision 36)
  if (shift && (!line || shift.siteId === line.siteId)) out.shiftId = shift.id;
  return out;
}
