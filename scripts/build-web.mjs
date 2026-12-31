import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'web');
const output = resolve(root, 'dist');
const template = await readFile(resolve(source, 'sw.js'), 'utf8');
const patterns = await readFile(resolve(root, 'rhythm-patterns.json'));
JSON.parse(patterns); // Fail the build before publishing a broken pattern selector.

await rm(output, { recursive: true, force: true });
await mkdir(output);
await cp(source, output, {
  recursive: true,
  filter: path => !basename(path).startsWith('.') && path !== resolve(source, 'sw.js')
});
await writeFile(resolve(output, 'rhythm-patterns.json'), patterns);

// Hash file names and bytes (including the worker source), not build time.
const digest = createHash('sha256').update(template);
const files = await readdir(output, { recursive: true, withFileTypes: true });
const assets = files.filter(file => file.isFile())
  .map(file => relative(output, resolve(file.parentPath, file.name)).replaceAll(sep, '/'))
  .sort();
if (!assets.includes('index.html')) throw new Error('Missing web/index.html');
for (const asset of assets) {
  digest.update(asset).update('\0').update(await readFile(resolve(output, asset))).update('\0');
}

const version = digest.digest('hex').slice(0, 20);
const worker = template.replace('__REVISION__', version)
  .replace('/*__FILES__*/[]', () => JSON.stringify(assets));
await writeFile(resolve(output, 'sw.js'), worker);
console.log(`Built dist/ with ${assets.length} offline assets (${version})`);
