import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseLessons } from './parse-lessons.mjs'

// Reads lessons/*/README.md for the MCP server. Drafts in lessons/parked/ sit one
// level deeper, so they aren't picked up here or by the site.
export function loadLessons(directory) {
  return parseLessons(
    readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({ slug: entry.name, file: path.join(directory, entry.name, 'README.md') }))
      .filter(({ file }) => existsSync(file))
      .map(({ slug, file }) => ({ slug, raw: readFileSync(file, 'utf8') })),
  )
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
