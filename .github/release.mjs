// Only the three pinned values may change automatically. Never use upstream data as Ruby code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const repo = 'gitalexcampos/oficina-cam';
const cask = 'Casks/oficina-cam.rb';
const semver = /^(?:0|[1-9]\d{0,6})\.(?:0|[1-9]\d{0,6})\.(?:0|[1-9]\d{0,6})$/;
const pin = /^  version "([\d.]+)"\n  sha256 arm:   "([a-f0-9]{64})",\n         intel: "([a-f0-9]{64})"$/m;
export const hash = data => createHash('sha256').update(data).digest('hex');

export function pins(text) {
  const match = text.match(pin);
  assert(match && semver.test(match[1]), 'Invalid version or checksum block');
  return {version: match[1], arm: match[2], intel: match[3]};
}

export function update(text, next) {
  const old = pins(text);
  assert(semver.test(next.version) && [next.arm, next.intel].every(x => /^[a-f0-9]{64}$/.test(x)));
  const previous = old.version.split('.').map(Number);
  const difference = next.version.split('.').map((n, i) => Number(n) - previous[i]).find(n => n !== 0);
  if (difference === undefined) {
    assert.deepEqual(next, old, 'A published checksum changed without a new version');
    return text;
  }
  assert(difference > 0, 'Refusing to downgrade the tap');
  return text.replace(pin, block => block.replace(old.version, next.version).replace(old.arm, next.arm).replace(old.intel, next.intel));
}

export async function verifiedRelease(release, download) {
  assert.equal(release.draft, false);
  assert.equal(release.prerelease, false);
  const tag = release.tag_name;
  const version = tag.slice(1);
  assert(semver.test(version) && tag === 'v' + version && release.published_at, 'Expected a published stable release');
  const base = 'https://github.com/' + repo + '/releases/download/' + tag + '/';
  async function asset(name, limit) {
    const matches = release.assets.filter(a => a.name === name);
    assert.equal(matches.length, 1, 'Missing or duplicate ' + name);
    const a = matches[0];
    assert.equal(a.state, 'uploaded');
    assert.equal(a.browser_download_url, base + name);
    assert(Number.isSafeInteger(a.size) && a.size > 0 && a.size <= limit, 'Invalid size for ' + name);
    const bytes = await download(base + name);
    assert.equal(bytes.length, a.size);
    const digest = hash(bytes);
    assert.equal(a.digest, 'sha256:' + digest, 'GitHub digest mismatch for ' + name);
    return {bytes, digest};
  }
  const sums = await asset('SHA256SUMS.txt', 1024 * 1024);
  const lines = sums.bytes.toString('utf8').trim().split(/\r?\n/);
  async function dmg(arch) {
    const name = 'Oficina-CAM_' + version + '_macos-' + arch + '.dmg';
    const {digest} = await asset(name, 512 * 1024 * 1024);
    const entries = lines.filter(line => line.endsWith('  ' + name));
    assert.deepEqual(entries, [digest + '  ' + name], 'Release checksum mismatch for ' + name);
    return digest;
  }
  return {version, arm: await dmg('arm64'), intel: await dmg('x64')};
}

async function fetchRelease(version) {
  assert(!version || semver.test(version));
  const url = 'https://api.github.com/repos/' + repo + '/releases/' + (version ? 'tags/v' + version : 'latest');
  const headers = {Accept: 'application/vnd.github+json'};
  if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
  const response = await fetch(url, {headers, redirect: 'error', signal: AbortSignal.timeout(30000)});
  assert(response.ok, 'Cannot read official release: HTTP ' + response.status);
  const release = await response.json();
  if (version) assert.equal(release.tag_name, 'v' + version);
  return verifiedRelease(release, async link => {
    const res = await fetch(link, {signal: AbortSignal.timeout(120000)});
    assert(res.ok, 'Cannot download ' + link);
    return Buffer.from(await res.arrayBuffer());
  });
}

async function run() {
  const [action, expected] = process.argv.slice(2);
  assert(['plan', 'stage', 'publish'].includes(action));
  const original = readFileSync(cask, 'utf8');
  const release = await fetchRelease();
  const current = update(original, release);
  const changed = current !== original;
  const digest = hash(current);
  console.log('Official release', release.version, 'cask SHA-256', digest, 'update', changed);
  if (action === 'plan') {
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, 'digest=' + digest + '\nchanged=' + changed + '\nversion=' + release.version + '\n');
    }
    return;
  }
  assert.equal(digest, expected, 'Release or cask changed during verification');
  if (action === 'stage') {
    // The initial tap only contains 0.100.2. Use the preceding official DMG for the upgrade fixture.
    const old = await fetchRelease(changed ? pins(original).version : '0.100.1');
    const prior = original.replace(pin, '  version "' + old.version + '"\n  sha256 arm:   "' + old.arm + '",\n         intel: "' + old.intel + '"');
    assert.equal(update(prior, release), current);
    if (changed) assert.equal(prior, original, 'Previous release no longer matches the tap');
    writeFileSync(process.env.RUNNER_TEMP + '/previous.rb', prior);
  }
  if (changed) writeFileSync(cask, current);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
