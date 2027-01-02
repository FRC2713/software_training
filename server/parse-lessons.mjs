// Turns lesson READMEs into numbered lessons and pages. The site bundles this at
// build time and the MCP server uses it at run time, so a page number means the
// same thing in both. It must stay free of Node and browser APIs.
// See lessons/README.md for the authoring convention.

/** @typedef {{ heading: string, markdown: string }} LessonPage */
/**
 * @typedef {object} Lesson
 * @property {string} slug
 * @property {string} title
 * @property {string} goal
 * @property {number} order
 * @property {string} section
 * @property {LessonPage[]} pages
 * @property {number} number Position in the course, counted from 1. Derived from
 *   `order` and never stored in content, so changing a lesson's `order` is the
 *   only edit needed to renumber everything.
 */

// Lessons without an explicit `section` fall into this bucket so they still
// render somewhere rather than silently disappearing from grouped views.
const UNSECTIONED = 'Lessons'

// Lessons only ever need a handful of flat scalar fields, so this reads just
// enough YAML frontmatter to cover that instead of pulling in a full parser.
/** @param {string} raw */
function parseFrontmatter(raw) {
  /** @type {Record<string, string>} */
  const data = {}
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!match) return { data, content: raw }
  for (const line of match[1].split('\n')) {
    const kv = /^(\w+):\s*(.*)$/.exec(line)
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  return { data, content: raw.slice(match[0].length) }
}

// A top-level `# Heading` starts a new page; anything deeper (`##`, `###`, ...)
// stays within the current page.
/** @param {string} body */
function splitIntoPages(body) {
  /** @type {LessonPage[]} */
  const pages = []
  let heading = ''
  /** @type {string[]} */
  let lines = []

  const flush = () => {
    const markdown = lines.join('\n').trim()
    if (heading || markdown) pages.push({ heading, markdown })
  }

  for (const line of body.split('\n')) {
    const match = /^#\s+(.*)$/.exec(line)
    if (match) {
      flush()
      heading = match[1].trim()
      lines = [`# ${heading}`]
    } else {
      lines.push(line)
    }
  }
  flush()

  return pages
}

/**
 * @param {{ slug: string, raw: string }[]} files Each lesson's folder name and README text.
 * @returns {Lesson[]} In course order.
 */
export function parseLessons(files) {
  return files
    .map(({ slug, raw }) => {
      const { data, content } = parseFrontmatter(raw)
      return {
        slug,
        title: data.title ?? slug,
        goal: data.goal ?? '',
        order: Number(data.order ?? 0),
        section: data.section || UNSECTIONED,
        pages: splitIntoPages(content),
      }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    .map((lesson, index) => ({ ...lesson, number: index + 1 }))
}
