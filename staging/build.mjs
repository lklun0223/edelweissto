import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const branch = 'workie/cloud-handoff-20261219';
const mainRegression = process.env.GITHUB_REF_NAME === 'main' && process.env.WORKIE_REGRESSION_ONLY === '1';
if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF_NAME !== branch && !mainRegression) {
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
// GitHub Pages does not interpret Cloudflare's _headers file.
const policy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src https://photon.komoot.io https://api.frankfurter.dev/v2/rates; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const originalPolicy = index.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0];
if (!originalPolicy) throw new Error('Workie CSP tag changed. Review the staging build before publishing.');
let stagingIndex = replaceExactlyOnce(replaceExactlyOnce(index, registration, ''), originalPolicy,
  `<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="robots" content="noindex, nofollow">`)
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
// Pages caches static assets independently of index.html. Use a revision-specific
// directory, including all module dependencies and styles, so a fresh entry point
// cannot silently load previous UI code. Retain the unversioned synthetic bundle
// for compatibility with open pages and the regression fixture's direct imports.
const revision = process.env.GITHUB_SHA;
if (revision) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Invalid staging revision.');
  const directory = 'nextgen-' + revision;
  await cp(new URL('nextgen/', output), new URL(directory + '/', output), {recursive:true});
  stagingIndex = stagingIndex.replaceAll('./nextgen/', './' + directory + '/');
  const previewPath = new URL(directory + '/p4-preview.mjs', output);
  const preview = await readFile(previewPath, 'utf8');
  await writeFile(previewPath, preview.replaceAll('./nextgen/', './' + directory + '/'));
}
await writeFile(new URL('index.html', output), stagingIndex);
await writeFile(new URL('.nojekyll', output), '');
await writeFile(new URL('404.html', output), '<!doctype html><title>Workie Staging</title><p>Page unavailable. <a href="/">Open Workie Staging</a>.</p>');
console.log('Built synthetic-only staging at', fileURLToPath(output));
