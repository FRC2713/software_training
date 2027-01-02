import { parseLessons, type Lesson } from '../../../server/parse-lessons.mjs'

export type { Lesson }

export interface LessonSection {
  title: string
  lessons: Lesson[]
}

// Every lesson's README.md doubles as its GitHub-facing docs and the site's
// content source - see lessons/README.md for the authoring convention.
const rawLessonFiles = import.meta.glob('../../../lessons/*/README.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

export const lessons: Lesson[] = parseLessons(
  Object.entries(rawLessonFiles).map(([path, raw]) => ({ slug: path.split('/').at(-2)!, raw })),
)

// Lessons grouped into sections, with section order determined by the first
// lesson (by `order`) that names each section. Both the index and the sidebar
// read from this so the grouping stays in one place.
export const lessonSections: LessonSection[] = lessons.reduce<LessonSection[]>((acc, lesson) => {
  const existing = acc.find((s) => s.title === lesson.section)
  if (existing) existing.lessons.push(lesson)
  else acc.push({ title: lesson.section, lessons: [lesson] })
  return acc
}, [])

export function getLesson(slug: string): Lesson | undefined {
  return lessons.find((lesson) => lesson.slug === slug)
}

// Cards, the sidebar, and cross-reference links all read a lesson's number from
// here, so none of them can disagree about it.
export function lessonNumber(slug: string): number {
  return getLesson(slug)?.number ?? 0
}

// The lesson that follows `slug` in `order`, or undefined if it's the last one.
export function nextLesson(slug: string): Lesson | undefined {
  const index = lessons.findIndex((lesson) => lesson.slug === slug)
  return index === -1 ? undefined : lessons[index + 1]
}

export type RunnableLanguage = 'python'

export interface RunnableSnippet {
  language: RunnableLanguage
  code: string
}

// Drives the playground panel: a page's first ```python fence is what gets
// loaded into it. Pages can still show other code samples in prose; only this
// one is treated as "the" runnable snippet for the page.
export function firstRunnableSnippet(markdown: string): RunnableSnippet | null {
  const match = /```python\r?\n([\s\S]*?)```/.exec(markdown)
  if (!match) return null
  return {
    language: 'python',
    code: match[1].trimEnd(),
  }
}

// A page can swap the Java playground for the visual block editor with a
// ```blocks fence whose body names a preset (see lib/blockPresets.ts). The
// fence is a directive, not content, so it never renders in the prose column.
const BLOCKS_FENCE = /```blocks\r?\n([\s\S]*?)```/

export function blocksPreset(markdown: string): string | null {
  const match = BLOCKS_FENCE.exec(markdown)
  if (!match) return null
  const preset = /preset:\s*(\S+)/.exec(match[1])
  return preset ? preset[1] : 'build'
}

export function stripBlocksFence(markdown: string): string {
  return markdown
    .replace(/```blocks\r?\n[\s\S]*?```/g, '')
    .replace(/```maze[\s\S]*?```/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// A page can swap the playground for the maze-generator demo with a ```maze
// fence. Like ```blocks it's a directive, not content, so it's stripped from
// the prose.
const MAZE_FENCE = /```maze\r?\n?([\s\S]*?)```/

export function hasMaze(markdown: string): boolean {
  return MAZE_FENCE.test(markdown)
}

// The maze fence can carry a `solver:` directive to reveal a solver control.
// The three canned modes drive the "what is an algorithm?" progression:
//   random — move to a random open neighbour (not an algorithm: unrepeatable)
//   naive  — fixed direction priority, no memory (an algorithm, but it loops)
//   wall   — the wall follower (an algorithm that works, if not optimally)
// The fourth, `java`, swaps the canned button for an editor where the student
// writes their own reactive solver in real Java, run through the maze round-trip.
// The fifth, `astar`, is the same editor but its harness also hands the student
// the whole Maze so they can plan a global shortest path (the A* lesson).
export type SolverMode = 'random' | 'naive' | 'wall' | 'python' | 'python-astar'

export function mazeSolver(markdown: string): SolverMode | null {
  const match = MAZE_FENCE.exec(markdown)
  if (!match) return null
  const m = /solver:\s*(python-astar|python|random|naive|wall)/.exec(match[1])
  return m ? (m[1] as SolverMode) : null
}
