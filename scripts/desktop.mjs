import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const action = process.argv[2];
const out = 'release/tauri';
const exe = resolve(out, 'keySaver.exe');

if (action === 'start') {
  execFileSync(exe, { stdio: 'inherit' });
} else {
  const manifest = 'src-tauri/Cargo.toml';
  const result = spawnSync('cargo', [action, '--release', '--locked', '--manifest-path', manifest], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  if (action === 'build') {
    const target = process.env.CARGO_TARGET_DIR || 'src-tauri/target';
    mkdirSync(out, { recursive: true });
    copyFileSync(resolve(target, 'release/keysaver.exe'), exe);
    const bytes = readFileSync(exe);
    const digest = createHash('sha256').update(bytes).digest('hex');
    writeFileSync(resolve(out, 'SHA256SUMS.txt'), digest + '  keySaver.exe\n');
    console.log(exe, (bytes.length / 1048576).toFixed(2), 'MiB');
  }
}
