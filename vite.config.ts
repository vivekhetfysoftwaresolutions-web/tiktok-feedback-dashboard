import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * SheetJS carries a page template for exporting sheets as HTML and a download path for browser extensions.
 * This app uses neither, and a second
 * <head> inside the page can stop Claude's sharing review, so both are left out.
 */
const noHtmlExport = () => ({
  name: 'sheetjs-without-html-export', enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/@e965[\\/]xlsx[\\/]xlsx\.mjs/.test(id)) return
    const out = code.replace(/var HTML_BEGIN = '[^'\n]*';/, "var HTML_BEGIN = '';")
      .replace(/\} else if\(typeof URL !== 'undefined' && !URL\.createObjectURL && typeof chrome === 'object'\) \{[\s\S]*?saveAs: true \}\);\s*\}/, '}') // browser-extension downloads, never used here
    if (out === code || out.includes('data:application/octet-stream') || out.includes('<head>')) throw new Error('SheetJS has changed: check the HTML export template in vite.config.ts')
    return { code: out, map: null }
  }
})
// One self-contained HTML file: it can be opened directly, or hosted anywhere.
export default defineConfig({ base: './', plugins: [noHtmlExport(), react(), viteSingleFile()], build: { chunkSizeWarningLimit: 4000 }, test: { environment: 'node' } })
