import { useMemo } from 'react'
import CodeMirror, { EditorView } from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { oneDark } from '@codemirror/theme-one-dark'
import { editorTheme, usePrefersDark } from '@/lib/editorTheme'

export function CodeBlockEditor({ code, isPython }: { code: string; isPython: boolean }) {
  const dark = usePrefersDark()

  const extensions = useMemo(() => {
    const ext = [editorTheme, EditorView.lineWrapping]
    if (isPython) ext.unshift(python())
    return ext
  }, [isPython])

  return (
    <CodeMirror
      value={code}
      editable={false}
      extensions={extensions}
      theme={dark ? oneDark : 'light'}
      basicSetup={{
        lineNumbers: isPython,
        foldGutter: false,
        highlightActiveLine: false,
        highlightActiveLineGutter: false,
        autocompletion: false,
      }}
    />
  )
}
