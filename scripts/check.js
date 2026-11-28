import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
async function visit(dir) {for (const f of await readdir(dir, {withFileTypes:true})) {const path = `${dir}/${f.name}`; if (f.isDirectory()) await visit(path); else if (f.name.endsWith('.js')) {const r = spawnSync(process.execPath, ['--check',path], {encoding:'utf8'}); if (r.status) {console.error(r.stderr); process.exitCode = 1;}}}}
for (const dir of ['src','scripts','public/js','admin','tests']) await visit(dir);
if (!process.exitCode) console.log('JavaScript syntax checks passed');