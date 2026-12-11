// Ledgerlight V5 — token launch radar (Node 22, standard library only).
// Reads the sealed DefiLlama snapshot, ranks the protocols that record no
// token by implied launch value (dashboard/model.js: V4 chain-aware odds x
// V3b Huber value with a primary-chain offset), writes board.json, data.js,
// the dashboard and screenshots, and dossier.json via the vendored
// make.fun library. Deterministic, offline, no wallet, no transactions.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleRadar, parseSealedSnapshot, validateBoard } from './lib/radar.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function flag(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputPath = flag('input', process.env.MAKEFUN_INPUT_DIR ?? '/input');
const snapshotPath = inputPath.endsWith('.json') ? inputPath : join(inputPath, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  process.stderr.write(`ledgerlight: no snapshot at ${snapshotPath}\n`);
  process.exit(2);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const sealed = parseSealedSnapshot(readFileSync(snapshotPath, 'utf8'));
const radarResult = assembleRadar(sealed);
const refusal = validateBoard(radarResult.boardRows, sealed);
if (refusal !== null) {
  process.stderr.write(`ledgerlight: board refused locally: ${refusal}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: radarResult.boardRows })}\n`, { mode: 0o644 });
writeFileSync(join(outDir, 'data.js'), radarResult.dataScript, { mode: 0o644 });

function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    chmodSync(join(to, name), 0o644);
    copied.push(name);
  }
  return copied;
}

copyDir(join(rootDir, 'dashboard'), join(outDir, 'dashboard'));
const shotFiles = copyDir(join(rootDir, 'screenshots'), join(outDir, 'screenshots'));
if (shotFiles.length < 3) {
  process.stderr.write(`ledgerlight: screenshots/ holds ${shotFiles.length}, need 3\n`);
  process.exit(1);
}

writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
  { mode: 0o644 },
);

process.stdout.write(
  `ledgerlight: ${radarResult.boardRows.length} rows, watchlist ${radarResult.data.audit.watchlist}/${sealed.watchlist.length}, ` +
  `odds AUC ${radarResult.data.oddsHead.auc.toFixed(3)} Brier ${radarResult.data.oddsHead.brier.toFixed(3)}, ` +
  `value miss x${radarResult.data.valueHead.miss.toFixed(2)} WF x${radarResult.data.valueHead.wfMiss.toFixed(2)}\n`,
);
