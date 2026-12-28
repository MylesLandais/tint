#!/usr/bin/env node
// Generates machine-readable agent & ontology artifacts from Tint's real TypeScript
// & Svelte source contracts:
//   - components.json     (public subpaths, deduplicated coverage inventory, extracted props + defaults, docs routes)
//   - capabilities.json   (M5 presentation capability descriptors for @nebula/tint/window)
//   - qualification.json  (declared V0-V7 coverage boundaries vs runtime verification schema)
//   - llms.txt            (concise agent documentation entry points + real coverage summary)
//
//   node scripts/component-manifest.mjs           # write artifacts
//   node scripts/component-manifest.mjs --check   # exit 1 if any artifact is stale
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { compositionGuides } from './compositions.mjs'
import { DOC_EXEMPT, GROUPED_DOCS } from './component-docs-map.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative) => readFileSync(path.join(ROOT, relative), 'utf8')

function resolveModule(from, specifier) {
  if (!specifier.startsWith('.')) return null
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

function parseTsFile(relativeFile) {
  const text = read(relativeFile)
  const script = relativeFile.endsWith('.svelte')
    ? text.match(/<script\s+lang=["']ts["']>([\s\S]*?)<\/script>/)?.[1] ?? null
    : text
  if (script === null) return null
  return ts.createSourceFile(relativeFile, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
}

function collectTypeProps(sf, typeName, relativeFile, visited = new Set()) {
  const key = `${relativeFile}::${typeName}`
  if (visited.has(key)) return []
  visited.add(key)

  const decls = new Map()
  const imports = new Map()
  sf.forEachChild((node) => {
    if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
      decls.set(node.name.text, node)
    } else if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text
      const bindings = node.importClause?.namedBindings
      if (bindings && ts.isNamedImports(bindings)) {
        for (const el of bindings.elements) {
          imports.set(el.name.text, { from: spec, imported: (el.propertyName ?? el.name).text })
        }
      }
    }
  })

  const out = new Map()
  const addMembers = (members, sourceFile) => {
    for (const member of members) {
      if (ts.isPropertySignature(member) && member.name) {
        const name = member.name.getText(sourceFile).replace(/^["']|["']$/g, '')
        out.set(name, {
          name,
          optional: Boolean(member.questionToken),
          type: member.type ? member.type.getText(sourceFile).replace(/\s+/g, ' ').trim() : 'unknown',
        })
      }
    }
  }

  const visitTypeNode = (node, sourceFile) => {
    if (!node) return
    if (ts.isTypeLiteralNode(node)) {
      addMembers(node.members, sourceFile)
    } else if (ts.isIntersectionTypeNode(node)) {
      node.types.forEach((child) => visitTypeNode(child, sourceFile))
    } else if (ts.isParenthesizedTypeNode(node)) {
      visitTypeNode(node.type, sourceFile)
    } else if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
      for (const prop of collectTypeProps(sourceFile, node.typeName.text, relativeFile, visited)) {
        out.set(prop.name, prop)
      }
    }
  }

  const decl = decls.get(typeName)
  if (decl) {
    if (ts.isInterfaceDeclaration(decl)) {
      if (decl.heritageClauses) {
        for (const clause of decl.heritageClauses) {
          for (const expr of clause.types) {
            if (ts.isIdentifier(expr.expression)) {
              for (const prop of collectTypeProps(sf, expr.expression.text, relativeFile, visited)) out.set(prop.name, prop)
            }
          }
        }
      }
      addMembers(decl.members, sf)
    } else {
      visitTypeNode(decl.type, sf)
    }
    return [...out.values()]
  }

  const imp = imports.get(typeName)
  if (imp) {
    const targetFile = resolveModule(relativeFile, imp.from)
    if (targetFile) {
      const targetSf = parseTsFile(targetFile)
      if (targetSf) return collectTypeProps(targetSf, imp.imported, targetFile, visited)
    }
  }
  return []
}

function extractSvelteProps(relativeFile) {
  if (!relativeFile || !existsSync(path.join(ROOT, relativeFile))) return []
  const sf = parseTsFile(relativeFile)
  if (!sf) return []

  const defaults = new Map()
  let propsTypeNode = null
  let propsTypeName = null

  const scan = (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
      const callee = node.initializer.expression.getText(sf)
      if (callee === '$props') {
        if (ts.isObjectBindingPattern(node.name)) {
          for (const el of node.name.elements) {
            if (el.initializer) {
              const propName = (el.propertyName ?? el.name).getText(sf).replace(/^["']|["']$/g, '')
              const val = el.initializer.getText(sf).replace(/\s+/g, ' ').trim()
              if (val.length <= 64) defaults.set(propName, val)
            }
          }
        }
        if (node.type) {
          if (ts.isTypeReferenceNode(node.type) && ts.isIdentifier(node.type.typeName)) {
            propsTypeName = node.type.typeName.text
          } else if (ts.isTypeLiteralNode(node.type)) {
            propsTypeNode = node.type
          }
        }
      }
    }
    ts.forEachChild(node, scan)
  }
  scan(sf)

  let props = []
  if (propsTypeName) {
    props = collectTypeProps(sf, propsTypeName, relativeFile)
  } else if (propsTypeNode) {
    for (const member of propsTypeNode.members) {
      if (ts.isPropertySignature(member) && member.name) {
        props.push({
          name: member.name.getText(sf).replace(/^["']|["']$/g, ''),
          optional: Boolean(member.questionToken),
          type: member.type ? member.type.getText(sf).replace(/\s+/g, ' ').trim() : 'unknown',
        })
      }
    }
  } else {
    props = collectTypeProps(sf, 'Props', relativeFile)
  }

  return props.map((prop) => {
    const def = defaults.get(prop.name)
    return def !== undefined ? { ...prop, default: def } : prop
  })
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
  const imports = new Map()
  const routesSource = read('src/docs/svelte/routes.ts')
  for (const [, name, spec] of routesSource.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+\.svelte)['"]/g)) {
    imports.set(name, path.relative(ROOT, path.resolve(ROOT, 'src/docs/svelte', spec)))
  }
  const pattern = /\{\s*path:\s*'components\/([^']+)',\s*label:\s*'((?:\\'|[^'])*)',\s*group:\s*'([^']+)',\s*description:\s*'((?:\\'|[^'])*)',\s*component:\s*(\w+)\s*\}/g
  for (const [, slug, label, group, description, compName] of routesSource.matchAll(pattern)) {
    const docFile = imports.get(compName) ?? null
    const docText = docFile && existsSync(path.join(ROOT, docFile)) ? read(docFile) : ''
    routes.set(slug, {
      label: label.replace(/\\'/g, "'"),
      group,
      description: description.replace(/\\'/g, "'"),
      docFile,
      hasApiRows: /\bprop:\s*'/.test(docText),
      hasInteractivePlayground: /Playground|type="range"|bind:value|selectOption|<select/.test(docText),
    })
  }
  return routes
}

function dirHasTests(relativeFile) {
  if (!relativeFile) return false
  const dir = path.join(ROOT, path.dirname(relativeFile))
  if (!existsSync(dir)) return false
  return readdirSync(dir).some((entry) => entry.endsWith('.test.ts'))
}

function extractWindowCapabilities() {
  const source = read('src/core/window/capabilities.ts')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const mod = { exports: {} }
  new Function('exports', 'module', compiled)(mod.exports, mod)
  return mod.exports.WINDOW_CAPABILITIES
}

const VISUAL_BASELINE_COMPONENTS = new Set([
  'src/svelte/components/window/WindowLayer.svelte',
  'src/svelte/components/window/PanelGroup.svelte',
  'src/svelte/components/window/ViewMenu.svelte',
])

export function buildArtifacts() {
  const manifest = JSON.parse(read('package.json'))
  const routes = docRoutes()
  const modules = []
  const uniqueBySource = new Map()

  for (const [subpath, target] of Object.entries(manifest.exports).sort((a, b) => a[0].localeCompare(b[0]))) {
    if (typeof target !== 'string' || !target.endsWith('.ts') || subpath === '.') continue
    const name = subpath.slice(2)
    const slug = GROUPED_DOCS[name] ?? name
    const route = routes.get(slug) ?? null
    const surf = collectSurface(target.slice(2))
    const components = [...surf.components.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([compName, sourcePath]) => {
        const props = extractSvelteProps(sourcePath)
        const hasUnitTests = dirHasTests(sourcePath)
        const hasVisualBaseline = Boolean(sourcePath && VISUAL_BASELINE_COMPONENTS.has(sourcePath))
        const entry = {
          id: `tint.${name}.${compName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
          name: compName,
          source: sourcePath,
          props,
        }
        if (sourcePath) {
          const prev = uniqueBySource.get(sourcePath)
          uniqueBySource.set(sourcePath, {
            name: compName,
            source: sourcePath,
            hasProps: Boolean(prev?.hasProps || props.length > 0),
            hasDocsRoute: Boolean(prev?.hasDocsRoute || route !== null),
            hasApiReference: Boolean(prev?.hasApiReference || route?.hasApiRows),
            hasInteractivePlayground: Boolean(prev?.hasInteractivePlayground || route?.hasInteractivePlayground),
            hasAutomatedTests: Boolean(prev?.hasAutomatedTests || hasUnitTests),
            hasVisualBaseline: Boolean(prev?.hasVisualBaseline || hasVisualBaseline),
          })
        }
        return entry
      })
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

  const inventory = [...uniqueBySource.values()]
  const pct = (n, total) => total ? Number(((n / total) * 100).toFixed(1)) : 0
  const coverage = {
    publicSubpaths: modules.length,
    uniquePublicComponents: inventory.length,
    withExtractedProps: inventory.filter((c) => c.hasProps).length,
    withDocsRoute: inventory.filter((c) => c.hasDocsRoute).length,
    withApiReference: inventory.filter((c) => c.hasApiReference).length,
    withInteractivePlayground: inventory.filter((c) => c.hasInteractivePlayground).length,
    withAutomatedTests: inventory.filter((c) => c.hasAutomatedTests).length,
    withVisualBaseline: inventory.filter((c) => c.hasVisualBaseline).length,
    percentages: {
      extractedProps: pct(inventory.filter((c) => c.hasProps).length, inventory.length),
      docsRoute: pct(inventory.filter((c) => c.hasDocsRoute).length, inventory.length),
      apiReference: pct(inventory.filter((c) => c.hasApiReference).length, inventory.length),
      interactivePlayground: pct(inventory.filter((c) => c.hasInteractivePlayground).length, inventory.length),
      automatedTests: pct(inventory.filter((c) => c.hasAutomatedTests).length, inventory.length),
      visualBaseline: pct(inventory.filter((c) => c.hasVisualBaseline).length, inventory.length),
    },
  }

  const windowCapabilities = extractWindowCapabilities()

  const tokens = [...new Set(['src/styles/themes/tint.css', 'src/styles/layout-scale.css'].flatMap(file =>
    [...read(file).matchAll(/^\s*--tint-([a-z0-9-]+)\s*:/gm)].map(match => match[1])))].sort()
  const tokenTypes = '// Generated by scripts/component-manifest.mjs from the CSS contract.\n' +
    'export type TintToken =\n' + tokens.map(name => "  | '--tint-" + name + "'").join('\n') + '\n'
  const compositions = compositionGuides(modules, routes)
  const componentsJson = JSON.stringify({
    schemaVersion: 2,
    package: manifest.name,
    version: manifest.version,
    coverage,
    tokens,
    compositions,
    modules,
  }, null, 2) + '\n'

  const capabilitiesJson = JSON.stringify({
    schemaVersion: 1,
    package: manifest.name,
    version: manifest.version,
    modules: [windowCapabilities],
  }, null, 2) + '\n'

  const qualificationJson = JSON.stringify({
    schemaVersion: 2,
    kind: 'declared-coverage',
    note: 'Declares Tint qualification gates and honest scope boundaries. Actual verified run results (commit SHA, environment, measured timings, and pass/fail status) are emitted separately at execution time and never conflated with static declarations.',
    package: manifest.name,
    coverageSummary: coverage,
    declaredGates: [
      {
        id: 'V0',
        name: 'Component contracts & pairwise prop coverage',
        command: 'npm run qualify:component',
        files: ['src/svelte/components/window/window.contracts.test.ts', 'src/docs/svelte/propsTable.test.ts'],
        coverageBoundary: 'Covers WindowLayer, PanelGroup (12 pairwise scenarios), ViewMenu, CodeEditor, Svelte usage compilation, and AST-checked doc prop tables; full pairwise expansion across all public components is incremental.',
      },
      {
        id: 'V1',
        name: 'Interaction sequences & lifecycle',
        command: 'npm run qualify:browser',
        files: ['e2e/window.spec.ts', 'e2e/qualification.spec.ts'],
        coverageBoundary: 'Covers pointer drag reorder, cross-group insertion, edge split, center join, Escape cancellation, Alt+Arrow keyboard equivalence, and media/iframe/editor preservation in Chromium; touch gestures remain future expansion.',
      },
      {
        id: 'V2',
        name: 'Visual regression baselines',
        command: 'npm run qualify:browser',
        files: ['e2e/qualification.spec.ts'],
        coverageBoundary: '7 initial deterministic Linux Chromium baselines (light/dark PanelGroup playground, 50-tab narrow overflow, vertical left tabs, Agentic IDE, 3D Editor, Diffusion); baseline updates require explicit review via --update-snapshots.',
      },
      {
        id: 'V3',
        name: 'Property-based compositor invariants',
        command: 'npm run qualify:property',
        files: ['src/core/window/layout.property.test.ts'],
        coverageBoundary: 'Exercises 19 core/window operations across 400 runs in fast CI and 5,000 runs in qualify:property plus 500 hostile JSON inputs; reproducible via TINT_PROPERTY_SEED=<seed>.',
      },
      {
        id: 'V4',
        name: 'Application E2E journeys',
        command: 'apps/gateway/web playwright gameplay-windows.spec.ts & gameplay-journeys.spec.ts',
        files: [],
        coverageBoundary: 'Deterministic fixture-backed Gateway journeys (18 Chromium tests); live provider sessions and signed-in trainer qualification run separately.',
      },
      {
        id: 'V5',
        name: 'Accessibility (WCAG 2.2 AA) & performance budgets',
        command: 'npm run qualify:browser',
        files: ['e2e/qualification.spec.ts', 'e2e/design-lab.spec.ts'],
        coverageBoundary: 'Automated axe-core WCAG 2.2 AA + p50/p95/p99 tab & layout timings + DOM node stability + optional JS heap delta; automated checks supplement but do not replace manual screen-reader auditing or long-session heap profiling.',
      },
      {
        id: 'V6',
        name: 'Interactive Design Lab & canonical patterns',
        command: 'npm run build',
        files: ['src/docs/WindowDoc.svelte', 'src/docs/PatternsDoc.svelte', 'src/svelte/design-lab/DesignLab.svelte'],
        coverageBoundary: 'Interactive PanelGroup playground, stateful media composition demo, and 6 canonical application patterns; remaining public components adopt playground/anatomy sections incrementally.',
      },
      {
        id: 'V7',
        name: 'Machine-readable manifests & ontology seam',
        command: 'npm run docs:manifest -- --check',
        files: ['components.json', 'capabilities.json', 'qualification.json', 'llms.txt'],
        coverageBoundary: 'Deterministic AST-extracted props/defaults and M5 WINDOW_CAPABILITIES descriptor; additional component capability descriptors extend capabilities.json incrementally.',
      },
    ],
    runRecordSchema: {
      commit: 'git-sha',
      branch: 'branch-name',
      environment: { os: 'linux', browser: 'chromium', node: 'semver' },
      timestamp: 'iso-8601',
      results: [{ gate: 'V0', status: 'passed | failed | skipped', durationMs: 0, seed: 'optional', metrics: {} }],
    },
  }, null, 2) + '\n'

  const llmsTxt = [
    '# Tint — Svelte 5 Design System & Workspace Composition Engine',
    '',
    'Import public components only from `@nebula/tint/<subpath>` exports.',
    '',
    'Start with `tint-guide <task>` or `node scripts/tint-guide.mjs <task>`. Use a component name for props, a token prefix for CSS variables or --json for tools.',
    ...compositions.map(c => `- ${c.name} (${c.docs}): ${c.layout}`),
    '',
    '## Inventory coverage (measured from source)',
    `- Public subpaths: ${coverage.publicSubpaths}`,
    `- Unique public Svelte components: ${coverage.uniquePublicComponents}`,
    `- With extracted prop contracts: ${coverage.withExtractedProps}/${coverage.uniquePublicComponents} (${coverage.percentages.extractedProps}%)`,
    `- With documentation route: ${coverage.withDocsRoute}/${coverage.uniquePublicComponents} (${coverage.percentages.docsRoute}%)`,
    `- With API reference rows: ${coverage.withApiReference}/${coverage.uniquePublicComponents} (${coverage.percentages.apiReference}%)`,
    `- With interactive playground controls: ${coverage.withInteractivePlayground}/${coverage.uniquePublicComponents} (${coverage.percentages.interactivePlayground}%)`,
    `- With automated unit/contract tests: ${coverage.withAutomatedTests}/${coverage.uniquePublicComponents} (${coverage.percentages.automatedTests}%)`,
    `- With Playwright visual regression baselines: ${coverage.withVisualBaseline}/${coverage.uniquePublicComponents} (${coverage.percentages.visualBaseline}%)`,
    '',
    '## Machine-readable entry points',
    '- `components.json`: Public subpaths, coverage inventory, component semantic IDs, AST-extracted TypeScript prop contracts + defaults, and doc routes.',
    '- `capabilities.json`: M5 agent-callable operations and invariants (`@nebula/tint/window`).',
    '- `qualification.json`: Declared V0–V7 qualification gate registry, explicit coverage boundaries, and runtime verification schema.',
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
    'src/core/theme/tokens.generated.ts': tokenTypes,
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
