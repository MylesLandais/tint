#!/usr/bin/env node
// Generates machine-readable agent & ontology artifacts from Tint's real TypeScript
// & Svelte source contracts:
//   - components.json     (all public subpaths, exported Svelte components, extracted prop signatures, docs routes)
//   - capabilities.json   (M5 presentation capability descriptors for @nebula/tint/window)
//   - qualification.json  (V0-V7 qualification gate registry)
//   - llms.txt            (concise agent documentation entry points)
//
//   node scripts/component-manifest.mjs           # write artifacts
//   node scripts/component-manifest.mjs --check   # exit 1 if any artifact is stale
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { DOC_EXEMPT, GROUPED_DOCS } from './component-docs-map.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative) => readFileSync(path.join(ROOT, relative), 'utf8')

function resolveModule(from, specifier) {
  const candidate = path.resolve(ROOT, path.dirname(from), specifier)
  for (const file of [candidate, `${candidate}.ts`, path.join(candidate, 'index.ts')]) {
    if (existsSync(file) && file.endsWith('.ts')) return path.relative(ROOT, file)
  }
  return null
}

function resolveSvelte(from, specifier) {
  const candidate = path.resolve(ROOT, path.dirname(from), specifier)
  return existsSync(candidate) ? path.relative(ROOT, candidate) : null
}

function extractSvelteProps(relativeFile) {
  if (!relativeFile || !existsSync(path.join(ROOT, relativeFile))) return []
  const text = read(relativeFile)
  const script = text.match(/<script\s+lang=["']ts["']>([\s\S]*?)<\/script>/)?.[1]
  if (!script) return []
  const sf = ts.createSourceFile(relativeFile, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const props = []
  sf.forEachChild((node) => {
    if ((ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name.text === 'Props') {
      const members = ts.isInterfaceDeclaration(node)
        ? node.members
        : ts.isTypeLiteralNode(node.type)
          ? node.type.members
          : []
      for (const member of members) {
        if (ts.isPropertySignature(member) && member.name) {
          props.push({
            name: member.name.getText(sf).replace(/^["']|["']$/g, ''),
            optional: Boolean(member.questionToken),
            type: member.type ? member.type.getText(sf).replace(/\s+/g, ' ').trim() : 'unknown',
          })
        }
      }
    }
  })
  return props
}

function collectSurface(file, visited = new Set()) {
  const result = { components: new Map(), values: new Set() }
  if (visited.has(file)) return result
  visited.add(file)
  const source = read(file)
  for (const [, name, specifier] of source.matchAll(/export\s*\{\s*default\s+as\s+(\w+)\s*\}\s*from\s*['"]([^'"]+\.svelte)['"]/g)) {
    result.components.set(name, resolveSvelte(file, specifier))
  }
  for (const [, isType, body, specifier] of source.matchAll(/export\s+(type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (isType || specifier.endsWith('.svelte')) continue
    for (const entry of body.split(',')) {
      const cleaned = entry.trim()
      if (!cleaned || cleaned.startsWith('type ')) continue
      result.values.add((cleaned.split(/\s+as\s+/).pop() ?? cleaned).trim())
    }
  }
  for (const [, specifier] of source.matchAll(/export\s+\*\s+from\s+['"]([^'"]+)['"]/g)) {
    if (/(^|\/)compatibility(\/|$)/.test(specifier)) continue
    const target = resolveModule(file, specifier)
    if (!target) continue
    const nested = collectSurface(target, visited)
    for (const [k, v] of nested.components) result.components.set(k, v)
    for (const v of nested.values) result.values.add(v)
  }
  for (const name of result.components.keys()) result.values.delete(name)
  return result
}

function docRoutes() {
  const routes = new Map()
  const pattern = /\{\s*path:\s*'components\/([^']+)',\s*label:\s*'((?:\\'|[^'])*)',\s*group:\s*'([^']+)',\s*description:\s*'((?:\\'|[^'])*)'/g
  for (const [, slug, label, group, description] of read('src/docs/svelte/routes.ts').matchAll(pattern)) {
    routes.set(slug, { label: label.replace(/\\'/g, "'"), group, description: description.replace(/\\'/g, "'") })
  }
  return routes
}

function extractWindowCapabilities() {
  const source = read('src/core/window/capabilities.ts')
  // Extract the static typed object via TS transpileModule into pure JS expression evaluation (no side effects).
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const mod = { exports: {} }
  new Function('exports', 'module', compiled)(mod.exports, mod)
  return mod.exports.WINDOW_CAPABILITIES
}

export function buildArtifacts() {
  const manifest = JSON.parse(read('package.json'))
  const routes = docRoutes()
  const modules = []

  for (const [subpath, target] of Object.entries(manifest.exports).sort((a, b) => a[0].localeCompare(b[0]))) {
    if (typeof target !== 'string' || !target.endsWith('.ts') || subpath === '.') continue
    const name = subpath.slice(2)
    const slug = GROUPED_DOCS[name] ?? name
    const route = routes.get(slug) ?? null
    const surf = collectSurface(target.slice(2))
    const components = [...surf.components.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([compName, sourcePath]) => ({
        id: `tint.${name}.${compName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
        name: compName,
        source: sourcePath,
        props: extractSvelteProps(sourcePath),
      }))
    modules.push({
      importPath: `@nebula/tint/${name}`,
      subpath: name,
      group: route?.group ?? (DOC_EXEMPT.has(name) ? 'Bindings and transports' : 'Undocumented'),
      docsRoute: route ? `#/components/${slug}` : null,
      description: route?.description ?? null,
      components,
      runtimeExports: [...surf.values].sort(),
    })
  }

  const windowCapabilities = extractWindowCapabilities()

  const componentsJson = JSON.stringify({
    schemaVersion: 1,
    package: manifest.name,
    version: manifest.version,
    modules,
  }, null, 2) + '\n'

  const capabilitiesJson = JSON.stringify({
    schemaVersion: 1,
    package: manifest.name,
    version: manifest.version,
    modules: [windowCapabilities],
  }, null, 2) + '\n'

  const qualificationJson = JSON.stringify({
    schemaVersion: 1,
    package: manifest.name,
    gates: [
      { id: 'V0', name: 'Component contracts & pairwise prop coverage', command: 'npm run qualify:component', files: ['src/svelte/components/window/window.contracts.test.ts', 'src/docs/svelte/propsTable.test.ts'] },
      { id: 'V1', name: 'Interaction sequences & lifecycle', command: 'npm run qualify:browser', files: ['e2e/window.spec.ts', 'e2e/qualification.spec.ts'] },
      { id: 'V2', name: 'Visual regression baselines', command: 'npm run qualify:browser', files: ['e2e/qualification.spec.ts'] },
      { id: 'V3', name: 'Property-based compositor invariants', command: 'npm run qualify:property', files: ['src/core/window/layout.property.test.ts'] },
      { id: 'V4', name: 'Application E2E journeys', command: 'apps/gateway/web playwright gameplay-windows.spec.ts & gameplay-journeys.spec.ts', files: [] },
      { id: 'V5', name: 'Accessibility (WCAG 2.2 AA) & performance budgets', command: 'npm run qualify:browser', files: ['e2e/qualification.spec.ts', 'e2e/design-lab.spec.ts'] },
      { id: 'V6', name: 'Interactive Design Lab & canonical patterns', command: 'npm run build', files: ['src/docs/WindowDoc.svelte', 'src/docs/PatternsDoc.svelte', 'src/svelte/design-lab/DesignLab.svelte'] },
      { id: 'V7', name: 'Machine-readable manifests & ontology seam', command: 'npm run docs:manifest -- --check', files: ['components.json', 'capabilities.json', 'qualification.json', 'llms.txt'] },
    ],
  }, null, 2) + '\n'

  const llmsTxt = [
    '# Tint — Svelte 5 Design System & Workspace Composition Engine',
    '',
    'Import public components only from `@nebula/tint/<subpath>` exports.',
    '',
    '## Machine-readable entry points',
    '- `components.json`: Public subpaths, component semantic IDs, extracted TypeScript prop contracts, and doc routes.',
    '- `capabilities.json`: M5 agent-callable operations and invariants (starting with `@nebula/tint/window`).',
    '- `qualification.json`: V0–V7 qualification gate registry and commands.',
    '- `components.md`: Human-readable generated component index.',
    '- `instructions.md`: Design rules, token contract, and anti-patterns.',
    '',
    '## Canonical workspace composition references',
    '- `#/components/window` (`src/docs/WindowDoc.svelte` & `src/docs/window/WindowCompositionDemo.svelte`): Unified Float/Dock/Split host, direct tab docking, stateful `<video>`/`<iframe>`/`CodeEditor`/`<canvas>` lifecycle, named layouts, and interactive `PanelGroup` playground.',
    '- `#/components/patterns` (`src/docs/PatternsDoc.svelte`): Six runnable patterns (Agentic IDE, Watch Together, Multi-Trainer Gameplay, Knowledge Workspace, 3D/World Editor, Diffusion Workflow).',
    '- `design-lab.html` (`src/svelte/design-lab/DesignLab.svelte`): Live token, theme, width, form, and composition lab.',
    '',
    '## Public subpaths',
    ...modules.map((m) => `- \`${m.importPath}\`: ${m.components.map((c) => c.name).join(', ') || `${m.runtimeExports.length} runtime exports`}${m.docsRoute ? ` (${m.docsRoute})` : ''}`),
    '',
  ].join('\n')

  return {
    'components.json': componentsJson,
    'capabilities.json': capabilitiesJson,
    'qualification.json': qualificationJson,
    'llms.txt': llmsTxt,
  }
}

function main(argv) {
  const artifacts = buildArtifacts()
  if (argv.includes('--check')) {
    let stale = false
    for (const [name, content] of Object.entries(artifacts)) {
      const full = path.join(ROOT, name)
      const current = existsSync(full) ? readFileSync(full, 'utf8') : ''
      if (current !== content) {
        console.error(`${name} is stale: run npm run docs:manifest`)
        stale = true
      }
    }
    if (stale) return 1
    console.log('Component manifests are current.')
    return 0
  }
  for (const [name, content] of Object.entries(artifacts)) {
    writeFileSync(path.join(ROOT, name), content)
    console.log(`wrote ${name}`)
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2))
}
