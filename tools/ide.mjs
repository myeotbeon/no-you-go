// node tools/ide.mjs [ask] [file...] | patch <file> | tools | call <tool> [json] — the agent's end of the line: it speaks MCP with the WebStorm in which this folder is open.
// WebStorm's end is under Settings, AI, MCP Server. The address is there, too. If it is another one: WEBSTORM_MCP=http://...
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ADDRESS = process.env.WEBSTORM_MCP ?? 'http://127.0.0.1:64542/stream'
const projectPath = join(import.meta.dirname, '..')
let session
let id = 0

const read = (line) => {
  try {
    return JSON.parse(line.replace(/^data: ?/, ''))
  } catch {
    return null
  }
}

/** One question, one answer. It can come as a stream of events, and then it is the one with our number on it. */
async function say(method, params, answer = true) {
  const response = await fetch(ADDRESS, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session && { 'mcp-session-id': session }) },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(answer && { id: ++id }) }),
    // When a dialog is open in the window, WebStorm says nothing at all. So this does not wait forever.
    signal: AbortSignal.timeout(90_000),
  })
  session = response.headers.get('mcp-session-id') ?? session
  if (!answer) return
  let heard = ''
  for await (const part of response.body.pipeThrough(new TextDecoderStream())) {
    heard += part
    const reply = heard.split(/\r?\n/).map(read).find((message) => message?.id === id)
    if (reply?.error) throw new Error(reply.error.message)
    if (reply) return reply.result
  }
  throw new Error(`no answer to ${method}: ${response.status} ${heard.slice(0, 200)}`)
}

async function call(name, args) {
  const { content = [], isError } = await say('tools/call', { name, arguments: { projectPath, ...args } })
  const text = content.map((part) => part.text ?? '').join('\n')
  if (isError) throw new Error(text)
  return text
}

/** What WebStorm thinks of these files. It has a minute for each answer. If that is not enough for all of them, it says so and nothing else, and then we ask again about each half. */
async function ask(files) {
  if (files.length === 0) return []
  const { items = [], more } = JSON.parse(await call('lint_files', { files, timeout: 60_000 }))
  const late = more || items.some(({ timedOut }) => timedOut)
  if (late && files.length > 1) return [...(await ask(files.slice(0, files.length >> 1))), ...(await ask(files.slice(files.length >> 1)))]
  if (late) return [`${files[0]} took too long`]
  return items.flatMap(({ filePath, notAnalyzedReason, problems = [] }) => [...(notAnalyzedReason ? [`${filePath} ${notAnalyzedReason}`] : []), ...problems.map(({ line, severity, description }) => `${filePath}:${line} ${severity} ${description}`)])
}

/** Everything that is not the way it was in the last commit. */
const changed = () => execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: projectPath, encoding: 'utf8' }).split('\n').filter((line) => line && !line.startsWith(' D')).map((line) => line.slice(3))

const [what = 'ask', ...rest] = process.argv.slice(2)
await say('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '1' } })
await say('notifications/initialized', {}, false)
if (what === 'tools') {
  const { tools } = await say('tools/list', {})
  for (const { name, description = '' } of tools) console.log(`${name}: ${description.trim().split('\n')[0]}`)
} else if (what === 'patch') console.log(await call('apply_patch', { input: readFileSync(rest[0], 'utf8') }))
else if (what === 'call') console.log(await call(rest[0], JSON.parse(rest[1] ?? '{}')))
else {
  const files = (rest.length > 0 ? rest : changed()).filter((file) => /^(?!release\b).*\.(ts|mjs|html)$/.test(file))
  const remarks = []
  for (let i = 0; i < files.length; i += 20) remarks.push(...(await ask(files.slice(i, i + 20))))
  for (const remark of remarks) console.log(remark)
  console.log(`${files.length} files, ${remarks.length} remarks`)
  process.exitCode = remarks.length > 0 ? 1 : 0
}
process.exit()
