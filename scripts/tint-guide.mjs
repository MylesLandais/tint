#!/usr/bin/env node
// No network or build tooling. Read the same inventory shipped to the consumer.
import { readFileSync } from 'node:fs'

const { modules, compositions, tokens } = JSON.parse(readFileSync(new URL('../components.json', import.meta.url), 'utf8'))
const [, , ...args] = process.argv
const query = args.filter(arg => arg !== '--json').join(' ').trim().toLowerCase()
const words = query.split(/[^a-z0-9]+/)
const matches = compositions.filter(c => c.keywords.some(k => words.includes(k)))
const guides = matches.map(({ keywords: _keywords, ...guide }) => guide)
const related = guides.length ? { compositions: guides } : {}
const component = modules.flatMap(m => m.components
  .filter(c => c.name.toLowerCase() === query || c.id === query)
  .map(c => ({ ...c, ...related, importPath: m.importPath, docs: m.docsRoute })))
const module = modules.find(m => m.importPath === query || m.subpath === query)
const token = query.replace(/^--tint-/, '')
const names = tokens.filter(t => t === token || t.startsWith(token + '-'))

function lookup() {
  if (!query || query === '--help') return {
    usage: 'tint-guide <task, component, public subpath or token> [--json]',
    tasks: compositions.map(c => c.name),
    examples: ['multiplayer card game', 'VTT', 'WorkspaceLayout', '@nebula/tint/window', '--tint-layer'],
  }
  if (component.length) return component
  if (query.startsWith('--tint-') && names.length) return names.map(n => 'var(--tint-' + n + ')')
  if (module) return { ...related, importPath: module.importPath, docs: module.docsRoute, components: module.components.map(c => c.name), exports: module.runtimeExports }
  if (guides.length) return guides
  if (names.length) return names.map(n => 'var(--tint-' + n + ')')
  process.exitCode = 1
  return { error: 'No match in this Tint version. Run tint-guide --help or search components.json.' }
}

const result = lookup()
if (args.includes('--json')) console.log(JSON.stringify(result))
else if (!Array.isArray(result)) console.log(JSON.stringify(result, null, 2))
else for (const entry of [...result, ...(result[0]?.compositions ?? [])]) {
  if (typeof entry === 'string') console.log(entry)
  else if (entry.props) {
    console.log(`import { ${entry.name} } from '${entry.importPath}'\n${entry.docs} · ${entry.source}`)
    for (const p of entry.props) console.log(`  ${p.name}${p.optional ? '?' : ''}: ${p.type}${p.default === undefined ? '' : ' = ' + p.default}`)
    if (!entry.props.length) console.log('No extracted props. Read the source before using this component.')
  } else {
    console.log(`${entry.name} · ${entry.docs}\n${entry.layout}`)
    for (const [from, symbols] of Object.entries(entry.imports)) console.log(`import { ${symbols.join(', ')} } from '${from}'`)
    for (const check of entry.verify) console.log('- ' + check)
  }
}
