import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hash, pins, update, verifiedRelease} from './release.mjs';

const text = readFileSync('Casks/oficina-cam.rb', 'utf8');
const initial = pins(text);
const version = '123.456.789';
const base = 'https://github.com/gitalexcampos/oficina-cam/releases/download/v' + version + '/';

function fixture() {
  const files = new Map();
  const release = {tag_name: 'v' + version, published_at: '2026-12-28', draft: false, prerelease: false, assets: []};
  function add(name, bytes) {
    const url = base + name;
    files.set(url, bytes);
    release.assets.push({name, size: bytes.length, state: 'uploaded', digest: 'sha256:' + hash(bytes), browser_download_url: url});
  }
  for (const cpu of ['arm64', 'x64']) add('Oficina-CAM_' + version + '_macos-' + cpu + '.dmg', Buffer.from(cpu));
  add('SHA256SUMS.txt', Buffer.from(release.assets.map(a => a.digest.slice(7) + '  ' + a.name).join('\n') + '\n'));
  return {release, files, validate: () => verifiedRelease(release, url => files.get(url))};
}

test('standard cask uses the versioned official DMG for each Mac and never deletes user data', () => {
  assert.match(text, /arch arm: "arm64", intel: "x64"/);
  assert.ok(text.includes(base.replace(version, '#{version}') + 'Oficina-CAM_#{version}_macos-#{arch}.dmg'));
  assert.match(text, /app "Oficina CAM\.app"/);
  assert.match(text, /auto_updates true/);
  assert.doesNotMatch(text, /zap|preflight|postflight|uninstall|quarantine|:no_check|:latest/);
  assert.notEqual(initial.arm, initial.intel);
});

test('both pins change together and the resulting update is idempotent', async () => {
  const result = await fixture().validate();
  assert.deepEqual(result, {version, arm: hash('arm64'), intel: hash('x64')});
  const next = update(text, result);
  assert.deepEqual(pins(next), result);
  assert.equal(update(next, result), next);
  assert.equal(next.split('\n').filter((line, n) => line !== text.split('\n')[n]).length, 3);
  assert.throws(() => update(next, initial));
  assert.throws(() => update(text, {...initial, arm: hash('replaced')}));
  assert.throws(() => update(text, {...result, version: '1.0.1"'}));
});

for (const [name, mutate] of Object.entries({
  draft: r => r.draft = true,
  prerelease: r => r.prerelease = true,
  unpublished: r => r.published_at = null,
  'unsafe tag': r => r.tag_name = 'v1.2.3/evil',
  'missing Intel DMG': r => r.assets.splice(1, 1),
  'missing checksums': r => r.assets.pop(),
  duplicate: r => r.assets.push(r.assets[0]),
  pending: r => r.assets[1].state = 'starter',
  'foreign host': r => r.assets[0].browser_download_url = 'https://example.org/file.dmg',
  'swapped architectures': r => r.assets[0].browser_download_url = r.assets[1].browser_download_url,
  'truncated file': r => r.assets[0].size++,
  'bad GitHub digest': r => r.assets[1].digest = 'sha256:' + hash('different'),
  'modified DMG': (r, files) => files.set(r.assets[1].browser_download_url, Buffer.from('bad')),
  'disagreement with signed-off release sums': (r, files) => {
    const manifest = r.assets[2];
    const data = Buffer.from(files.get(manifest.browser_download_url).toString().replace(hash('arm64'), hash('different')));
    files.set(manifest.browser_download_url, data);
    manifest.digest = 'sha256:' + hash(data);
  }
})) {
  test('rejects ' + name, async () => {
    const {release, files, validate} = fixture();
    mutate(release, files);
    await assert.rejects(validate);
  });
}
