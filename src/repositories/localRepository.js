import { mkdir, readFile, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
export const emptyState = () => ({ version: 1, articles: [], vulnerabilities: [], relations: [], logs: [], feedCache: {} });
export class LocalRepository {
  constructor(directory) { this.directory = directory; this.file = path.join(directory, 'archive.json'); }
  async read() {
    try { return JSON.parse(await readFile(this.file, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return emptyState(); throw error; }
  }
  async write(state) {
    await mkdir(this.directory, { recursive: true });
    const tmp = `${this.file}.${randomUUID()}.tmp`;
    const handle = await open(tmp, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(state, null, 2)); await handle.sync(); } finally { await handle.close(); }
    try { await rename(tmp, this.file); } catch (error) { await unlink(tmp).catch(() => {}); throw error; }
  }
}
