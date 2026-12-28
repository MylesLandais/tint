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

describe('trusted developer guide', () => {
  it('answers from this installed version without network or project context', async () => {
    const { execFileSync } = await import('node:child_process')
    const cli = path.join(ROOT, 'scripts/tint-guide.mjs')
    const query = (name: string) => JSON.parse(execFileSync(process.execPath, [cli, name, '--json'], { encoding: 'utf8' }))
    expect(query('multiplayer card game')[0].imports['@nebula/tint/canvas']).toContain('Canvas')
    expect(query('editor')[0].compositions[0].name).toBe('Docked editor')
    expect(query('collection').compositions[0].name).toBe('Collection explorer')
    expect(query('VTT')[0].docs).toBe('#/components/immersive')
    expect(query('WorkspaceLayout')[0].props).toContainEqual(expect.objectContaining({ name: 'immersive', default: 'false' }))
    expect(query('--tint-layer')).toContain('var(--tint-layer-tools)')
    expect(query('@nebula/tint/presentation').exports).toContain('placeCanvasOverlay')
    expect(() => query('MadeUpWidget')).toThrow()
  })
})
