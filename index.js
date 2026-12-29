import { randomBytes } from 'node:crypto'
import { isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { mkdir as fsMkdir, realpath as fsRealpath } from 'node:fs/promises'

export const name = 'dsh-quick-chat'

const ROUTE_PATH = '/api/dsh-quick-chat/prepare'
const PRESET_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i

export function resolveDshHome(env = process.env, home = homedir()) {
  const configured = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  return resolve(configured || join(home, '.dsh'))
}

export function quickChatRoot(env = process.env, home = homedir()) {
  return join(resolveDshHome(env, home), 'dsh-quick-chat', 'sessions')
}

export function createWorkspaceName(now = new Date(), random = randomBytes(3).toString('hex')) {
  const pad = (value) => String(value).padStart(2, '0')
  return `chat-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}-${random}`
}

export function resolveConfig(input) {
  if (input === undefined || input === null) return { preset: 'standard' }
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('dsh-quick-chat: plugin configuration must be an object')
  }
  const preset = input.preset === undefined ? 'standard' : input.preset
  if (typeof preset !== 'string' || !PRESET_PATTERN.test(preset.trim())) {
    throw new TypeError('dsh-quick-chat: preset must be a valid preset id')
  }
  return { preset: preset.trim() }
}

export async function createWorkspaceDirectory(root, options = {}) {
  const { fsImpl = { mkdir: fsMkdir, realpath: fsRealpath }, now, random } = options
  if (!isAbsolute(root)) throw new TypeError('dsh-quick-chat: workspace root must be absolute')
  const directory = join(root, createWorkspaceName(now, random))
  await fsImpl.mkdir(directory, { recursive: true })
  return fsImpl.realpath(directory)
}

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

export function createPrepareHandler(options = {}) {
  const getConfig = options.getConfig ?? (() => resolveConfig(undefined))
  const getRoot = options.getRoot ?? (() => quickChatRoot())
  const createDirectory = options.createDirectory ?? ((root) => createWorkspaceDirectory(root, {
    fsImpl: options.fsImpl,
    now: options.now,
    random: options.random,
  }))
  return async function prepare(request) {
    if (request.method !== 'POST') {
      return jsonResponse({ error: { code: 'method-not-allowed', message: 'Use POST.' } }, 405, { allow: 'POST' })
    }
    try {
      const path = await createDirectory(getRoot())
      return jsonResponse({ path, preset: getConfig().preset })
    } catch (error) {
      console.error('[dsh-quick-chat] failed to prepare workspace:', error)
      return jsonResponse({ error: { code: 'prepare-failed', message: 'The workspace directory could not be prepared.' } }, 500)
    }
  }
}

export function createPrepareRoute(handler) {
  return { path: ROUTE_PATH, methods: ['POST'], requestBody: 'buffered', fetch: handler }
}

export function apply(ctx, rawConfig) {
  const { preset } = resolveConfig(rawConfig)
  ctx.inject(['connection'], (scopedCtx) => {
    const connection = scopedCtx.get('connection')
    if (connection === undefined || connection.fetch === undefined) {
      throw new Error('dsh-quick-chat: connection fetch service is unavailable')
    }
    const handler = createPrepareHandler({ getConfig: () => ({ preset }) })
    scopedCtx.effect(() => connection.fetch.register(createPrepareRoute(handler)), 'dsh-quick-chat: prepare route')
  })
}
