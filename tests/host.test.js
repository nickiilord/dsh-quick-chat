import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import {
  resolveDshHome,
  quickChatRoot,
  createWorkspaceName,
  createWorkspaceDirectory,
  resolveConfig,
  createPrepareHandler,
} from '../index.js'

test('resolveDshHome prefers a non-empty DSH_HOME', () => {
  assert.equal(resolveDshHome({ DSH_HOME: 'D:\\custom-data' }), 'D:\\custom-data')
})

test('resolveDshHome ignores an empty or whitespace DSH_HOME', () => {
  const home = resolveDshHome({ DSH_HOME: '   ' }, 'C:\\Users\\test')
  assert.equal(home, 'C:\\Users\\test\\.dsh')
})

test('quickChatRoot points at the sessions directory', () => {
  const home = join(tmpdir(), 'dsh-home')
  assert.equal(quickChatRoot({ DSH_HOME: home }), join(home, 'dsh-quick-chat', 'sessions'))
})

test('createWorkspaceName includes local time and a random suffix', () => {
  const name = createWorkspaceName(new Date(2026, 11, 29, 10, 50, 12), 'abc123')
  assert.equal(name, 'chat-20261229-105012-abc123')
})

test('createWorkspaceDirectory creates a new isolated directory each time', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-quick-chat-test-'))
  try {
    const first = await createWorkspaceDirectory(root, {
      now: new Date(2026, 11, 29, 10, 50, 12),
      random: 'abc123',
    })
    const second = await createWorkspaceDirectory(root, {
      now: new Date(2026, 11, 29, 10, 50, 13),
      random: 'def456',
    })
    assert.notEqual(first, second)
    assert.equal(basename(first), 'chat-20261229-105012-abc123')
    assert.equal(basename(second), 'chat-20261229-105013-def456')
    assert.equal((await stat(first)).isDirectory(), true)
    assert.equal((await stat(second)).isDirectory(), true)
    const file = join(first, 'keep.txt')
    await writeFile(file, 'existing data')
    await createWorkspaceDirectory(root, {
      now: new Date(2026, 11, 29, 10, 50, 12),
      random: 'abc123',
    })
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

test('prepare handler rejects non-POST and creates a new directory per POST', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-quick-chat-handler-'))
  try {
    const handler = createPrepareHandler({
      getRoot: () => root,
      getConfig: () => ({ preset: 'standard' }),
    })
    assert.equal((await handler(new Request('http://test/api/dsh-quick-chat/prepare', { method: 'GET' }))).status, 405)
    const first = await handler(new Request('http://test/api/dsh-quick-chat/prepare', { method: 'POST' }))
    const second = await handler(new Request('http://test/api/dsh-quick-chat/prepare', { method: 'POST' }))
    assert.equal(first.status, 200)
    assert.equal(second.status, 200)
    const firstBody = await first.json()
    const secondBody = await second.json()
    assert.equal(firstBody.preset, 'standard')
    assert.equal(secondBody.preset, 'standard')
    assert.notEqual(firstBody.path, secondBody.path)
    assert.equal((await stat(firstBody.path)).isDirectory(), true)
    assert.equal((await stat(secondBody.path)).isDirectory(), true)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
