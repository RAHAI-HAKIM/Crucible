/** Limits of the F2 contract: UTF-8, 2 MB at most. */
export const CSV_MAX_MB = 2;

/** Messages are short codes under `admin.import.errors`. */
export type CsvFileError = 'type' | 'size' | 'empty' | 'encoding' | 'failed';

/** Checks what the contract says about the file itself. Columns and rows are checked by the server. */
export async function csvFileError(file: File): Promise<CsvFileError | null> {
  if (!/\.csv$/i.test(file.name)) return 'type';
  if (file.size > CSV_MAX_MB * 1024 * 1024) return 'size';
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    return text.trim() === '' ? 'empty' : null;
  } catch (e) {
    // TextDecoder throws a TypeError on bytes that are not UTF-8; anything else means the file could not be read
    return e instanceof TypeError ? 'encoding' : 'failed';
  }
}
