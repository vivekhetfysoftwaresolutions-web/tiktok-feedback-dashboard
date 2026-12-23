import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
// Claude reviews each hosted file before it can be shared by invitation. These are the things that review cannot handle.
it.skipIf(!existsSync('dist/index.html'))('the built page holds nothing that blocks sharing', () => {
  const s = readFileSync('dist/index.html', 'utf8')
  expect(s.match(/<head[\s>]/g)?.length).toBe(1)
  expect(s.match(/<html[\s>]/g)?.length).toBe(1)
  expect(s).not.toMatch(/srcdoc|data:[a-z]+\/|<iframe|<object|<embed|<script[^>]+src=|<link|cdnjs|XMLHttpRequest|new WebSocket/)
})
