import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveDshHome, quickChatDirectory, prepareWorkspace, resolveConfig, createPrepareHandler } from '../index.js'

test('resolveDshHome prefers a non-empty DSH_HOME', () => {
  assert.equal(resolveDshHome({ DSH_HOME: 'D:\\custom-data' }), 'D:\\custom-data')
})

test('resolveDshHome ignores an empty or whitespace DSH_HOME', () => {
  const home = resolveDshHome({ DSH_HOME: '   ' }, 'C:\\Users\\test')
  assert.equal(home, 'C:\\Users\\test\\.dsh')
})

test('quickChatDirectory adds the dedicated workspace segments', () => {
  const home = join(tmpdir(), 'dsh-home')
  assert.equal(quickChatDirectory({ DSH_HOME: home }), join(home, 'dsh-quick-chat', 'sessions', 'standard'))
})

test('prepareWorkspace is idempotent and keeps existing files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-quick-chat-test-'))
  try {
    const first = await prepareWorkspace(join(root, 'dsh-quick-chat', 'sessions', 'standard'))
    const second = await prepareWorkspace(join(root, 'dsh-quick-chat', 'sessions', 'standard'))
    assert.equal(first, second)
    assert.equal((await stat(first)).isDirectory(), true)
    const file = join(first, 'keep.txt')
    await writeFile(file, 'existing data')
    await prepareWorkspace(first)
    assert.equal(await readFile(file, 'utf8'), 'existing data')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('resolveConfig defaults to standard and rejects invalid presets', () => {
  assert.deepEqual(resolveConfig(undefined), { preset: 'standard' })
  assert.deepEqual(resolveConfig({ preset: 'standard' }), { preset: 'standard' })
  assert.throws(() => resolveConfig({ preset: '../bad' }))
  assert.throws(() => resolveConfig({ preset: 42 }))
})

test('prepare handler rejects non-POST and returns the prepared directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-quick-chat-handler-'))
  try {
    const handler = createPrepareHandler({ getDirectory: () => root, getConfig: () => ({ preset: 'standard' }) })
    assert.equal((await handler(new Request('http://test/api/dsh-quick-chat/prepare', { method: 'GET' }))).status, 405)
    const response = await handler(new Request('http://test/api/dsh-quick-chat/prepare', { method: 'POST' }))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { path: await prepareWorkspace(root), preset: 'standard' })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
