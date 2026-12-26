import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain ESM script; no declaration file.
import { renderIndex } from '../scripts/component-index.mjs'
// @ts-expect-error -- plain ESM script; no declaration file.
import { buildArtifacts } from '../scripts/component-manifest.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')

describe('component index & machine-readable manifests', () => {
  it('matches the public package surface (run node scripts/component-index.mjs)', () => {
    expect(readFileSync(path.join(ROOT, 'components.md'), 'utf8')).toBe(renderIndex())
  })

  it('is deterministic', () => {
    expect(renderIndex()).toBe(renderIndex())
  })

  it('matches generated V7 manifests (run npm run docs:manifest)', () => {
    const artifacts = buildArtifacts() as Record<string, string>
    for (const [name, expected] of Object.entries(artifacts)) {
      expect(readFileSync(path.join(ROOT, name), 'utf8'), `${name} out of date`).toBe(expected)
    }
  })
})
