import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

async function readJson(relativePath) {
  return JSON.parse(await readFile(join(root, relativePath), 'utf8'))
}

test('manifest targets DSH 0.4.0-rc.1 and declares runtime exports', async () => {
  const manifest = await readJson('package.json')
  assert.equal(manifest.name, '@nickiilord/dsh-quick-chat')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.private, undefined)
  assert.equal(manifest.publishConfig.access, 'public')
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.repository.url, 'git+https://github.com/nickiilord/dsh-quick-chat.git')
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.exports['.'], './index.js')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  assert.ok(manifest.files.includes('locale/*.json'))
  assert.ok(manifest.files.includes('icon.svg'))
  assert.equal(manifest.scripts.test, 'node --test "tests/*.test.js"')
})

test('locale metadata is present for both Chinese and English', async () => {
  const zh = await readJson('locale/zh.json')
  const en = await readJson('locale/en.json')
  assert.equal(zh.meta.title, '快速对话')
  assert.ok(zh.meta.description.includes('快速对话'))
  assert.equal(en.meta.title, 'Quick chat')
  assert.ok(en.meta.description.includes('sidebar'))
})

test('client module does not load private DSH UI packages', async () => {
  const source = await readFile(join(root, 'client.js'), 'utf8')
  assert.equal(/require\(['"]@deepseek-ai\//.test(source), false)
  assert.ok(source.includes("window.__ModuleLoader__.load"))
  assert.ok(source.includes("id: '@nickiilord/dsh-quick-chat'"))
  assert.ok(source.includes("require('react')"))
  assert.ok(source.includes('sidebar.footer.action'))
  assert.ok(source.includes("agentPreset:"))
  assert.ok(source.includes("STANDARD_PRESET"))
  assert.ok(source.includes("api/dsh-quick-chat/prepare"))
})

test('icon is a self-contained SVG within the size limit', async () => {
  const icon = await readFile(join(root, 'icon.svg'))
  assert.ok(icon.length <= 256 * 1024)
  assert.ok(icon.toString('utf8').includes('viewBox="0 0 36 36"'))
  assert.equal(/<(script|image|foreignObject|style)\b/i.test(icon.toString('utf8')), false)
})

test('patch inserts one uniquely named bundle row', async () => {
  const patch = await readFile(join(root, 'cordis.patch.yml'), 'utf8')
  assert.ok(patch.includes('id: dsh-quick-chat'))
  assert.ok(patch.includes("name: '@nickiilord/dsh-quick-chat'"))
})
