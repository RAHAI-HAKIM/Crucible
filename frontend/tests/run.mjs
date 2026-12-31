/**
 * Runs the tests with Node's own test runner and the project's Vite configuration, so no package is added.
 * `node tests/run.mjs [folder]`, for example `node tests/run.mjs inspection-plans`.
 */
import { readdirSync } from 'node:fs';
import { after, describe } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv[2] ?? '';
const files = readdirSync(`${root}tests`, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.startsWith(only) && /\.test\.tsx?$/.test(f)).sort();
if (!files.length) throw new Error(`No test found in tests/${only}`);

// live mode, as in production: the mock transport is never loaded
const vite = await createServer({ root, mode: 'live', appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
after(() => vite.close());
for (const f of files) describe(f, async () => void (await vite.ssrLoadModule(`/tests/${f}`)));
