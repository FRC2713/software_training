import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

// Reads lessons/*/README.md for the MCP server. The site parses the same files
// at build time in site/src/lib/lessons.ts. Keep the two in step: page numbers
// and lesson numbers here have to match what a student sees on the site.
// Drafts in lessons/parked/ sit one level deeper, so neither one picks them up.

function parseFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!match) return { data: {}, content: raw }
  const data = {}
  for (const line of match[1].split('\n')) {
    const kv = /^(\w+):\s*(.*)$/.exec(line)
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  return { data, content: raw.slice(match[0].length) }
}

function splitIntoPages(body) {
  const pages = []
  let heading = ''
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

export function loadLessons(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ slug: entry.name, file: path.join(directory, entry.name, 'README.md') }))
    .filter(({ file }) => existsSync(file))
    .map(({ slug, file }) => {
      const { data, content } = parseFrontmatter(readFileSync(file, 'utf8'))
      return {
        slug,
        title: data.title ?? slug,
        goal: data.goal ?? '',
        order: Number(data.order ?? 0),
        section: data.section || 'Lessons',
        pages: splitIntoPages(content),
      }
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    .map((lesson, index) => ({ ...lesson, number: index + 1 }))
}

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []

/** Pages that contain every word, best matches first. */
export function searchLessons(lessons, query, limit) {
  const wanted = [...new Set(words(query))]
  if (wanted.length === 0) return []
  const results = []
  for (const lesson of lessons) {
    const title = words(`${lesson.title} ${lesson.goal}`).join(' ')
    lesson.pages.forEach((page, index) => {
      const heading = words(page.heading).join(' ')
      const text = words(page.markdown).join(' ')
      let score = 0
      for (const word of wanted) {
        const inTitle = title.includes(word)
        const inHeading = heading.includes(word)
        const count = text.split(word).length - 1
        if (!inTitle && !inHeading && count === 0) return
        score += (inTitle ? 8 : 0) + (inHeading ? 5 : 0) + Math.min(count, 5)
      }
      results.push({ lesson, page, pageNumber: index + 1, score, excerpt: excerpt(page.markdown, wanted) })
    })
  }
  return results
    .sort((a, b) => b.score - a.score || a.lesson.number - b.lesson.number || a.pageNumber - b.pageNumber)
    .slice(0, limit)
}

function excerpt(markdown, wanted) {
  const text = markdown.replace(/^#.*\n+/, '').replace(/\s+/g, ' ').trim()
  const lower = text.toLowerCase()
  const hits = wanted.map((word) => lower.indexOf(word)).filter((at) => at >= 0)
  const start = Math.max(0, (hits.length ? Math.min(...hits) : 0) - 60)
  const end = Math.min(text.length, start + 240)
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}
