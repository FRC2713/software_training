import { lazy, Suspense } from 'react'

const CodeBlockEditor = lazy(() =>
  import('@/components/CodeBlockEditor').then((m) => ({ default: m.CodeBlockEditor })),
)

// A read-only, syntax-highlighted rendering of a fenced code block in the prose.
// Python blocks get language highlighting + line numbers; other fences (e.g.
// ```text``` output samples) get the same themed surface without either. The
// code is readable while the highlighter downloads, at the same size, so the
// page doesn't jump when it arrives.
export function CodeBlock({ code, language }: { code: string; language?: string }) {
  const isPython = language === 'python'
  const label = isPython ? 'Python example' : language ? `${language} example` : 'Output'

  return (
    <div className="not-prose my-4 overflow-hidden rounded-lg border border-border bg-[var(--code-bg)]">
      <div className="border-b border-border bg-muted px-3 py-1.5">
        <span className="brand-subheading text-[11px] uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      </div>
      <Suspense
        fallback={
          <pre className="px-2 py-3 font-mono text-[14.5px] leading-[1.55] whitespace-pre-wrap text-foreground">
            {code}
          </pre>
        }
      >
        <CodeBlockEditor code={code} isPython={isPython} />
      </Suspense>
    </div>
  )
}
