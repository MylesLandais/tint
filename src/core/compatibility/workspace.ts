/** One-release transport boundary. */
export type WorkspaceProtocol = 'current' | 'legacy'
export const workspaceProxyPrefixes = ['/api/workspace', '/api/workbench'] as const
export function workspaceRoute(path: string, protocol: WorkspaceProtocol = 'current'): string {
  return `${workspaceProxyPrefixes[protocol === 'legacy' ? 1 : 0]}/${path}`
}
export function workspaceClientHeader(protocol: WorkspaceProtocol = 'current'): string {
  return protocol === 'legacy' ? 'X-Workbench-Client' : 'X-Workspace-Client'
}
