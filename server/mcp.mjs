import { searchLessons } from './lessons.mjs'

// A read-only MCP server over stateless Streamable HTTP. It has no sign-in
// because it serves only the lessons, which are already public on GitHub. Never
// add progress, names or code runs here: those belong to a signed-in student.
//
// The server has no npm dependencies, so this speaks the small part of the
// protocol it needs by hand: initialize, ping, tools/list and tools/call.

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const INSTRUCTIONS =
  "Read Red Hawk Robotics' programming lessons. Use them to teach in the team's own order and words: search for a topic, read the lesson, and point the student to its link. Help students work out exercises themselves instead of handing over answers. Check what earlier lessons cover before relying on an idea, and say when no lesson covers something."

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

class ToolError extends Error {}

function createTools(lessons, siteUrl) {
  const link = (lesson, page = 1) =>
    `${siteUrl}/#/lesson/${lesson.slug}${page > 1 ? `/${page}` : ''}`
  const summary = (lesson) => ({
    lesson: lesson.slug,
    number: lesson.number,
    title: lesson.title,
    goal: lesson.goal,
    section: lesson.section,
    url: link(lesson),
  })
  const integer = (value, name, min, max) => {
    if (!Number.isInteger(value) || value < min || value > max)
      throw new ToolError(`\`${name}\` must be a whole number from ${min} to ${max}.`)
    return value
  }

  return [
    {
      name: 'list_lessons',
      description: 'List every lesson in teaching order, with its section, goal and page headings.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      run: () => ({
        lessons: lessons.map((lesson) => ({
          ...summary(lesson),
          pages: lesson.pages.map((page) => page.heading),
        })),
      }),
    },
    {
      name: 'search_lessons',
      description:
        'Find lesson pages that contain every word of a search, best first. Try one or two plain words, such as "loop" or "state machine".',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 200 },
          limit: { type: 'integer', minimum: 1, maximum: 25, default: 10 },
        },
        required: ['query'],
        additionalProperties: false,
      },
      run: ({ query, limit = 10 }) => {
        if (typeof query !== 'string' || !query.trim() || query.length > 200)
          throw new ToolError('`query` must be 1 to 200 characters.')
        return {
          results: searchLessons(lessons, query, integer(limit, 'limit', 1, 25)).map((hit) => ({
            lesson: hit.lesson.slug,
            number: hit.lesson.number,
            title: hit.lesson.title,
            page: hit.pageNumber,
            heading: hit.page.heading,
            excerpt: hit.excerpt,
            url: link(hit.lesson, hit.pageNumber),
          })),
        }
      },
    },
    {
      name: 'get_lesson',
      description:
        'Read a lesson as Markdown: every page, or one page. Python blocks are runnable on the site. `blocks` and `maze` blocks stand for interactive playgrounds there.',
      inputSchema: {
        type: 'object',
        properties: {
          lesson: { type: 'string', description: 'The `lesson` value from list_lessons or search_lessons' },
          page: { type: 'integer', minimum: 1, description: 'Page number. Leave out for the whole lesson' },
        },
        required: ['lesson'],
        additionalProperties: false,
      },
      run: ({ lesson: slug, page }) => {
        const lesson = lessons.find((candidate) => candidate.slug === slug)
        if (!lesson) throw new ToolError('No lesson has that name. Use list_lessons to find it.')
        const first = page === undefined ? 1 : integer(page, 'page', 1, lesson.pages.length)
        const pages = page === undefined ? lesson.pages : [lesson.pages[first - 1]]
        return {
          ...summary(lesson),
          page_count: lesson.pages.length,
          pages: pages.map((item, index) => ({
            page: first + index,
            url: link(lesson, first + index),
            markdown: item.markdown,
          })),
        }
      },
    },
  ]
}

/** Returns a function from one JSON-RPC message to its reply, or null for none. */
export function createMcp({ lessons, siteUrl, version }) {
  const tools = createTools(lessons, siteUrl.replace(/\/+$/, ''))

  return (message) => {
    const valid =
      message && typeof message === 'object' && !Array.isArray(message) && message.jsonrpc === '2.0'
    const id = valid && ['string', 'number'].includes(typeof message.id) ? message.id : null
    const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } })
    if (!valid) return fail(-32600, 'Send one JSON-RPC 2.0 message.')
    // Notifications, and replies to requests this server never makes.
    if (message.id === undefined || typeof message.method !== 'string') return null
    if (id === null) return fail(-32600, 'Invalid request id.')
    const reply = (result) => ({ jsonrpc: '2.0', id, result })
    const params = message.params ?? {}

    switch (message.method) {
      case 'initialize':
        return reply({
          protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion)
            ? params.protocolVersion
            : PROTOCOL_VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'hawk-learn', version },
          instructions: INSTRUCTIONS,
        })
      case 'ping':
        return reply({})
      case 'tools/list':
        return reply({
          tools: tools.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
            annotations,
          })),
        })
      case 'tools/call': {
        const tool = tools.find((candidate) => candidate.name === params.name)
        if (!tool) return fail(-32602, 'Unknown tool.')
        const args = params.arguments ?? {}
        try {
          if (typeof args !== 'object' || Array.isArray(args)) throw new ToolError('Arguments must be an object.')
          const unknown = Object.keys(args).find((key) => !Object.hasOwn(tool.inputSchema.properties, key))
          if (unknown) throw new ToolError(`Unknown argument \`${unknown.slice(0, 50)}\`.`)
          return reply({ content: [{ type: 'text', text: JSON.stringify(tool.run(args)) }] })
        } catch (error) {
          if (!(error instanceof ToolError)) {
            console.error('mcp tool failed', tool.name, error)
            return fail(-32603, 'Something went wrong.')
          }
          return reply({ isError: true, content: [{ type: 'text', text: error.message }] })
        }
      }
      default:
        return fail(-32601, 'Method not found.')
    }
  }
}
