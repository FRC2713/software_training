import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadLessons } from './lessons.mjs'
import { createMcp } from './mcp.mjs'

const lessons = loadLessons(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lessons'))
const mcp = createMcp({ lessons, siteUrl: 'https://learn.example.org/', version: 'test' })
const request = (method, params) => mcp({ jsonrpc: '2.0', id: 1, method, params })
const call = (name, args) => {
  const { result } = request('tools/call', { name, arguments: args })
  const { text } = result.content[0]
  return result.isError ? { error: text } : JSON.parse(text)
}

test('loads every lesson once, in teaching order, without parked drafts', () => {
  assert.ok(lessons.length > 30)
  assert.deepEqual(lessons.map((l) => l.number), lessons.map((_, i) => i + 1))
  assert.deepEqual(lessons.map((l) => l.order), lessons.map((l) => l.order).sort((a, b) => a - b))
  assert.ok(!lessons.some((l) => l.slug === 'parked'))
  for (const lesson of lessons) {
    assert.ok(lesson.goal, `${lesson.slug} has a goal`)
    assert.ok(lesson.pages.length > 0, `${lesson.slug} has pages`)
  }
})

test('negotiates a protocol version and stays quiet on notifications', () => {
  const hello = (protocolVersion) => request('initialize', { protocolVersion }).result.protocolVersion
  assert.equal(hello('2025-06-18'), '2025-06-18')
  assert.equal(hello('1999-01-01'), '2025-11-25')
  assert.equal(mcp({ jsonrpc: '2.0', method: 'notifications/initialized' }), null)
  assert.deepEqual(request('ping').result, {})
  assert.equal(request('resources/list').error.code, -32601)
  for (const invalid of [null, [], 'x', { id: 1, method: 'ping' }]) assert.equal(mcp(invalid).error.code, -32600)
})

test('offers only read-only lesson tools', () => {
  const { tools } = request('tools/list').result
  assert.deepEqual(tools.map((t) => t.name), ['list_lessons', 'search_lessons', 'get_lesson'])
  assert.ok(tools.every((t) => t.annotations.readOnlyHint && !('run' in t)))
})

test('search finds a page, and its link and number open that page', () => {
  const [top] = call('search_lessons', { query: 'state machine', limit: 3 }).results
  const page = call('get_lesson', { lesson: top.lesson, page: top.page })
  assert.equal(page.pages.length, 1)
  assert.equal(page.pages[0].page, top.page)
  assert.ok(page.pages[0].markdown.startsWith(`# ${top.heading}`))
  assert.ok(top.url.startsWith(`https://learn.example.org/#/lesson/${top.lesson}`))
  assert.deepEqual(call('search_lessons', { query: 'zzqqxx' }).results, [])
})

test('get_lesson returns the whole lesson by default', () => {
  const whole = call('get_lesson', { lesson: lessons[0].slug })
  assert.equal(whole.pages.length, whole.page_count)
  assert.deepEqual(whole.pages.map((p) => p.markdown), lessons[0].pages.map((p) => p.markdown))
})

test('bad arguments come back as messages an agent can act on', () => {
  assert.match(call('get_lesson', { lesson: '../server' }).error, /list_lessons/)
  assert.match(call('get_lesson', { lesson: lessons[0].slug, page: 999 }).error, /whole number/)
  assert.match(call('search_lessons', { query: ' ' }).error, /1 to 200/)
  assert.match(call('search_lessons', { query: 'loop', limit: 1000 }).error, /whole number/)
  assert.match(call('list_lessons', { who: 'me' }).error, /Unknown argument/)
  assert.equal(request('tools/call', { name: 'get_progress' }).error.code, -32602)
})
