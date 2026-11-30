/**
 * Registers the shared CodeAtlas obsidian Monaco editor theme once.
 */
export function defineCodeAtlasMonacoTheme(monaco) {
  monaco.editor.defineTheme('codeatlas-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#0B0D0E',
      'editor.lineHighlightBackground': '#67E8F912',
      'editor.selectionBackground': '#67E8F92E',
      'editorLineNumber.foreground': '#52525B',
      'editorLineNumber.activeForeground': '#A1A1AA',
      'editorGutter.background': '#0B0D0E',
    },
  });
}
