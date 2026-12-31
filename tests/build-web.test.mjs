import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('web build includes only game assets and changes revision with their content', async t => {
  const root = await mkdtemp(join(tmpdir(), 'visual-rhythm-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = file => join(root, file);
  await mkdir(path('web/js'), { recursive: true });
  await mkdir(path('scripts'));
  for (const file of ['scripts/build-web.mjs', 'web/sw.js', 'rhythm-patterns.json']) {
    await cp(new URL('../' + file, import.meta.url), path(file));
  }
  await writeFile(path('web/index.html'), '<script src="./js/game.js"></script>');
  await writeFile(path('web/js/game.js'), 'const version = 1;');
  await writeFile(path('web/.DS_Store'), 'local');
  const build = async () => {
    execFileSync(process.execPath, [path('scripts/build-web.mjs')]);
    return readFile(path('dist/sw.js'), 'utf8');
  };
  const worker = await build();
  assert.deepEqual((await readdir(path('dist'))).sort(), ['index.html', 'js', 'rhythm-patterns.json', 'sw.js']);
  assert.match(worker, /"index.html","js\/game.js","rhythm-patterns.json"/);
  assert.doesNotMatch(worker, /__REVISION__|__FILES__/);
  assert.equal(await build(), worker);
  await writeFile(path('web/js/game.js'), 'const version = 2;');
  assert.notEqual(await build(), worker);
});
