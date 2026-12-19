import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const branch = 'workie/cloud-handoff-20261219';
if ((process.env.CF_PAGES || process.env.CF_PAGES_BRANCH) && process.env.CF_PAGES_BRANCH !== branch) {
  throw new Error(`Staging builds are restricted to ${branch}.`);
}

const source = new URL('../', import.meta.url);
const output = new URL('../.workie-staging/', import.meta.url);
const excluded = new Set(['sync-firebase.mjs', 'sync-ui.mjs']);
const appFiles = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'nextgen'];

function replaceExactlyOnce(text, original, replacement) {
  const segments = text.split(original);
  if (segments.length !== 2) throw new Error('Workie entry point changed. Review the staging build before publishing.');
  return segments.join(replacement);
}

const repositoryPath = 'nextgen/repository.mjs';
const repository = await readFile(new URL(repositoryPath, source), 'utf8');
const sampleOnly = replaceExactlyOnce(repository, `export function workspacePreview() {
  if(typeof location==='undefined'||!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return null;
  const mode=new URLSearchParams(location.search).get('workspace');
  return ['empty','sample'].includes(mode)?mode:null;
}`, `export function workspacePreview() {
  return 'sample';
}`);

const index = await readFile(new URL('index.html', source), 'utf8');
const registration = `if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      .then(() => console.log('SW registered'))
      .catch(e => console.error('SW error:', e));
  });
}`;
const stagingIndex = replaceExactlyOnce(index, registration, '')
  .replace('<title>Workie</title>', '<title>Workie Staging</title>');

await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const file of appFiles) {
  await cp(new URL(file, source), new URL(file, output), {
    recursive: true,
    filter: path => !excluded.has(path.split('/').at(-1)),
  });
}
await writeFile(new URL(repositoryPath, output), sampleOnly);
await writeFile(new URL('index.html', output), stagingIndex);
await cp(new URL('_headers', import.meta.url), new URL('_headers', output));
await writeFile(new URL('404.html', output), '<!doctype html><title>Workie Staging</title><p>Page unavailable. <a href="/">Open Workie Staging</a>.</p>');
console.log('Built synthetic-only staging at', fileURLToPath(output));
