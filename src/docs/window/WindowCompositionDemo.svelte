<script lang="ts">
  import Film from '@lucide/svelte/icons/film'
  import FileCode from '@lucide/svelte/icons/file-code'
  import Globe from '@lucide/svelte/icons/globe'
  import MessageSquare from '@lucide/svelte/icons/message-square'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import Sparkles from '@lucide/svelte/icons/sparkles'
  import Volume2 from '@lucide/svelte/icons/volume-2'
  import VolumeX from '@lucide/svelte/icons/volume-x'
  import { untrack } from 'svelte'
  import { CodeEditor } from '../../svelte/components/code-editor'
  import {
    PRIMARY_LEAF, ViewMenu, WindowLayer, arrangeWindows, closeWindow, collapseWindow, deleteNamedLayout,
    loadNamedLayout, maximizeWindow, moveTab, openWindow, readNamedLayouts,
    saveNamedLayout, setGroupTabs, windowGroup,
    type NamedWindowLayouts, type ViewMenuLayout, type WindowFrame, type WindowItem, type WindowLayout,
    type WindowRect, type WindowTabPlacement, type WindowTabPresentation,
  } from '../../svelte/components/window'

  type VisibilityPolicy = 'keep-playing' | 'pause-when-hidden' | 'mute-when-collapsed'

  const items: readonly WindowItem[] = [
    { id: 'media', title: 'Media player', icon: Film },
    { id: 'editor', title: 'Code editor', icon: FileCode },
    { id: 'embed', title: 'Embedded frame', icon: Globe },
    { id: 'canvas', title: 'Canvas', icon: Sparkles },
    { id: 'conversation', title: 'Conversation', icon: MessageSquare },
    { id: 'inspector', title: 'Inspector', icon: SlidersHorizontal },
  ]
  const known = (id: string) => items.some((item) => item.id === id)

  function buildWatchTogetherLayout(): WindowLayout {
    return {
      version: 1,
      sizes: { left: 280, right: 320, bottom: 180 },
      groups: [
        { id: 'media', tabs: ['media', 'embed'], active: 'media', place: 'split', rect: { x: 24, y: 24, width: 440, height: 300 }, tabPresentation: 'both' },
        { id: 'editor', tabs: ['editor', 'canvas'], active: 'editor', place: 'split', rect: { x: 64, y: 64, width: 440, height: 300 }, tabPresentation: 'both' },
        { id: 'conversation', tabs: ['conversation', 'inspector'], active: 'conversation', place: 'split', rect: { x: 104, y: 40, width: 320, height: 340 }, tabPresentation: 'icon' },
      ],
      tree: {
        kind: 'split',
        id: 'split-root',
        direction: 'horizontal',
        weights: [1.45, 1.35, 0.95],
        children: [
          {
            kind: 'split',
            id: 'split-media-col',
            direction: 'vertical',
            weights: [1.6, 1],
            children: [{ kind: 'group', id: 'media' }, { kind: 'primary' }],
          },
          { kind: 'group', id: 'editor' },
          { kind: 'group', id: 'conversation' },
        ],
      },
    }
  }

  function buildDevSplitLayout(): WindowLayout {
    return {
      version: 1,
      sizes: { left: 280, right: 320, bottom: 180 },
      groups: [
        { id: 'inspector', tabs: ['inspector', 'canvas'], active: 'inspector', place: 'split', rect: { x: 24, y: 24, width: 280, height: 340 }, tabPresentation: 'icon' },
        { id: 'editor', tabs: ['editor'], active: 'editor', place: 'split', rect: { x: 64, y: 24, width: 480, height: 340 }, tabPresentation: 'both' },
        { id: 'embed', tabs: ['embed', 'media'], active: 'media', place: 'split', rect: { x: 84, y: 120, width: 420, height: 220 }, tabPresentation: 'both' },
        { id: 'conversation', tabs: ['conversation'], active: 'conversation', place: 'split', rect: { x: 104, y: 24, width: 320, height: 340 }, tabPresentation: 'both' },
      ],
      tree: {
        kind: 'split',
        id: 'split-dev-root',
        direction: 'horizontal',
        weights: [0.8, 1.5, 1],
        children: [
          { kind: 'group', id: 'inspector' },
          {
            kind: 'split',
            id: 'split-dev-center',
            direction: 'vertical',
            weights: [1.4, 1],
            children: [{ kind: 'group', id: 'editor' }, { kind: 'group', id: 'embed' }],
          },
          { kind: 'group', id: 'conversation' },
        ],
      },
    }
  }

  const STORAGE_KEY = 'tint.doc.window.named-layouts.v1'
  function loadStoredNamed(): NamedWindowLayouts {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
      return raw ? readNamedLayouts(JSON.parse(raw), known) : {}
    } catch { return {} }
  }

  let layout = $state.raw<WindowLayout>(buildWatchTogetherLayout())
  let namedLayouts = $state.raw<NamedWindowLayouts>({
    'Watch Together': buildWatchTogetherLayout(),
    'Dev Split': buildDevSplitLayout(),
    ...loadStoredNamed(),
  })
  let presetName = $state('')
  let activePreset = $state('Watch Together')
  let primaryRect = $state.raw<WindowRect | null>(null)
  let stageElement = $state<HTMLElement | null>(null)
  let frames = $state.raw<WindowFrame[]>([])

  // Lifecycle instrumentation: counts should remain 1 across every layout transition.
  let mounts = $state<Record<string, number>>({})
  let lifecycleLog = $state<string[]>([])

  function trackMount(_node: HTMLElement, id: string) {
    untrack(() => {
      const next = (mounts[id] ?? 0) + 1
      mounts = { ...mounts, [id]: next }
      lifecycleLog = [`mount:${id} (#${next})`, ...lifecycleLog].slice(0, 12)
    })
    return {
      destroy() {
        lifecycleLog = [`unmount:${id}`, ...lifecycleLog].slice(0, 12)
      },
    }
  }

  // ---- Media playback state (owned by the application, outside Tint) ----
  const queue = [
    { id: 'ep1', title: 'Pokémon — Indigo Watch Party', duration: '22:14' },
    { id: 'lofi', title: 'Synthwave Coding Radio', duration: 'LIVE' },
    { id: 'vod', title: 'Gym Battle Highlight VOD', duration: '08:42' },
  ] as const
  let currentTrack = $state<string>(queue[0].id)
  let userPlaying = $state(true)
  let userMuted = $state(true)
  let visibilityPolicy = $state<VisibilityPolicy>('keep-playing')
  let mediaTime = $state(0)
  let mediaActualPlaying = $state(false)
  let mediaActualMuted = $state(true)
  let videoEl = $state<HTMLVideoElement | null>(null)

  const mediaVisible = $derived(Boolean(frames.find((f) => f.id === 'media')?.rect))
  const mediaCollapsed = $derived(Boolean(windowGroup(layout, 'media')?.collapsed))

  // Synthesize a real offline video stream from an offscreen canvas so <video> plays in every browser without external URLs.
  $effect(() => {
    const video = videoEl
    if (!video) return
    const source = document.createElement('canvas')
    source.width = 320
    source.height = 180
    const ctx = source.getContext('2d')
    let frame = 0
    let raf = 0
    const draw = () => {
      if (ctx) {
        const styles = getComputedStyle(video)
        const bg = styles.getPropertyValue('--tint-bg').trim() || 'rgb(18, 22, 30)'
        const accent = styles.getPropertyValue('--tint-accent').trim() || 'rgb(96, 165, 250)'
        const ink = styles.getPropertyValue('--tint-ink').trim() || 'rgb(240, 244, 248)'
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, source.width, source.height)
        ctx.strokeStyle = accent
        ctx.lineWidth = 3
        ctx.beginPath()
        for (let x = 0; x <= source.width; x += 8) {
          const y = 96 + Math.sin((x + frame * 3) * 0.04) * 28
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.fillStyle = ink
        ctx.font = '600 14px sans-serif'
        const trackTitle = queue.find((q) => q.id === currentTrack)?.title ?? 'Media Stream'
        ctx.fillText(trackTitle, 14, 28)
        ctx.font = '12px monospace'
        ctx.fillText(`stream frame ${frame}`, 14, 164)
      }
      frame++
      raf = requestAnimationFrame(draw)
    }
    draw()
    const stream = typeof source.captureStream === 'function' ? source.captureStream(24) : null
    if (stream) {
      video.srcObject = stream
      void video.play().catch(() => {})
    }
    const syncTime = () => {
      mediaTime = video.currentTime
      mediaActualPlaying = !video.paused
      mediaActualMuted = video.muted
    }
    const timer = setInterval(syncTime, 250)
    video.addEventListener('play', syncTime)
    video.addEventListener('pause', syncTime)
    video.addEventListener('volumechange', syncTime)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(timer)
      video.removeEventListener('play', syncTime)
      video.removeEventListener('pause', syncTime)
      video.removeEventListener('volumechange', syncTime)
      stream?.getTracks().forEach((t) => t.stop())
    }
  })

  // Enforce the application's configured visibility/collapse policy without touching Tint's layout engine.
  $effect(() => {
    const video = videoEl
    if (!video) return
    const shouldPlay = userPlaying && (visibilityPolicy !== 'pause-when-hidden' || mediaVisible)
    const shouldMute = userMuted || (visibilityPolicy === 'mute-when-collapsed' && mediaCollapsed)
    video.muted = shouldMute
    mediaActualMuted = shouldMute
    if (shouldPlay && video.paused) void video.play().catch(() => {})
    else if (!shouldPlay && !video.paused) video.pause()
    mediaActualPlaying = !video.paused
  })

  // ---- Stateful CodeEditor, Canvas, Conversation, Form, and Iframe ----
  let code = $state(`-- Watch-together + agentic layout demo\nlocal session = {\n  channel = "indigo-lounge",\n  sync = true,\n}\n\nfunction on_layout_change(next)\n  return next.version == 1\nend\n`)
  let canvasEl = $state<HTMLCanvasElement | null>(null)
  let canvasFrames = $state(0)
  let pulses = $state<{ x: number; y: number; r: number }[]>([])

  $effect(() => {
    const canvas = canvasEl
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf = 0
    let count = 0
    const tick = () => {
      count++
      if (count % 6 === 0) canvasFrames = count
      if (ctx) {
        const styles = getComputedStyle(canvas)
        const bg = styles.getPropertyValue('--tint-panel').trim() || 'rgb(20, 24, 32)'
        const accent = styles.getPropertyValue('--tint-accent').trim() || 'rgb(96, 165, 250)'
        const muted = styles.getPropertyValue('--tint-muted').trim() || 'rgb(148, 163, 184)'
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const cx = canvas.width / 2, cy = canvas.height / 2
        for (let i = 0; i < 6; i++) {
          const angle = count * 0.025 + (i * Math.PI) / 3
          const x = cx + Math.cos(angle) * 52
          const y = cy + Math.sin(angle) * 34
          ctx.fillStyle = i % 2 === 0 ? accent : muted
          ctx.beginPath()
          ctx.arc(x, y, 6, 0, Math.PI * 2)
          ctx.fill()
        }
        for (const p of pulses) {
          ctx.strokeStyle = accent
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  })

  const iframeDoc = `<!doctype html><html><body style="margin:0;padding:12px;font:13px/1.4 system-ui,sans-serif;background:#11161f;color:#e6edf3">
    <div style="font-weight:600;margin-bottom:6px">Embedded frame</div>
    <div id="embed-id"></div>
    <div id="embed-tick">tick 0</div>
    <script>
      window.__embedInstance = 'inst-' + Math.random().toString(36).slice(2, 8);
      window.__embedTick = 0;
      document.getElementById('embed-id').textContent = 'instance ' + window.__embedInstance;
      setInterval(function () {
        window.__embedTick += 1;
        document.getElementById('embed-tick').textContent = 'tick ' + window.__embedTick;
      }, 200);
    ${'<'}/script></body></html>`

  let messages = $state([
    { id: 1, author: 'Maya', text: 'Synced watch session ready. Try floating or moving the media tab.' },
    { id: 2, author: 'Trainer', text: 'Keeping the script open beside playback.' },
  ])
  let chatDraft = $state('')
  function sendMessage(event: Event) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    messages = [...messages, { id: messages.length + 1, author: 'You', text }]
    chatDraft = ''
  }

  let formNote = $state('Indigo League watch party')
  let formSync = $state(true)
  let formQuality = $state('1080p')

  const mode = $derived<ViewMenuLayout>(layout.tree ? 'split' : layout.groups.some((g) => g.place === 'float') ? 'float' : 'dock')
  const primaryStyle = $derived.by(() => {
    if (!layout.tree || !primaryRect || !stageElement) return 'inset: 0'
    const box = stageElement.getBoundingClientRect()
    return `left:${Math.max(0, primaryRect.x - box.x)}px;top:${Math.max(0, primaryRect.y - box.y)}px;width:${primaryRect.width}px;height:${primaryRect.height}px`
  })

  function setMode(next: ViewMenuLayout) {
    if (next === 'float' || next === 'dock') layout = arrangeWindows(layout, next)
    else if (next === 'split') layout = buildWatchTogetherLayout()
  }

  function saveCurrentPreset() {
    const key = presetName.trim()
    if (!key) return
    namedLayouts = saveNamedLayout(namedLayouts, key, layout)
    activePreset = key
    presetName = ''
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(namedLayouts)) } catch { /* ignore */ }
  }

  function applyPreset(name: string) {
    const loaded = loadNamedLayout(namedLayouts, name, known)
    if (loaded) { layout = loaded; activePreset = name }
  }

  function removePreset(name: string) {
    namedLayouts = deleteNamedLayout(namedLayouts, name)
    if (activePreset === name) activePreset = ''
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(namedLayouts)) } catch { /* ignore */ }
  }

  function moveMediaToConversation() {
    const conv = windowGroup(layout, 'conversation')
    if (conv) layout = moveTab(layout, 'media', { stack: conv.id })
  }

  function moveMediaBackToSplit() {
    layout = moveTab(layout, 'media', { split: PRIMARY_LEAF, edge: 'top' })
  }

  function toggleMediaCollapse() {
    const g = windowGroup(layout, 'media')
    if (g) layout = collapseWindow(layout, g.id, !g.collapsed)
  }

  function toggleMediaMaximize() {
    const g = windowGroup(layout, 'media')
    if (!g) return
    layout = maximizeWindow(layout, layout.maximized === g.id ? null : g.id)
  }

  function setConvTabs(options: { tabPlacement?: WindowTabPlacement; tabPresentation?: WindowTabPresentation }) {
    const g = windowGroup(layout, 'conversation')
    if (g) layout = setGroupTabs(layout, g.id, options)
  }
</script>

<section class="composition" aria-labelledby="composition-heading" data-composition-demo>
  <header class="comp-header">
    <div>
      <h2 id="composition-heading">Workspace composition &amp; media lifecycle</h2>
      <p>Canonical reference consumer using <code>WindowLayer</code> and <code>core/window</code> with real stateful views: HTML5 <code>&lt;video&gt;</code>, CodeMirror <code>CodeEditor</code>, live <code>&lt;iframe&gt;</code>, animated <code>&lt;canvas&gt;</code>, conversation, and inspector form. Drag any tab directly to reorder inside a tab bar, transfer into another group at a precise insertion line, drop onto a panel edge to split, or drop onto a panel center to join. Every mount counter stays at <code>1</code> across all transitions.</p>
    </div>
    <div class="comp-actions">
      <ViewMenu layouts={['float', 'dock', 'split']} value={mode} onChange={setMode}
        windows={items.map(({ id, title }) => ({ id, label: title, open: windowGroup(layout, id) !== undefined }))}
        onWindowChange={(id, open) => { layout = open ? openWindow(layout, id) : closeWindow(layout, id) }} />
    </div>
  </header>

  <div class="comp-bar" role="toolbar" aria-label="Composition operations">
    <div class="bar-group">
      <span class="bar-label">Layouts</span>
      {#each Object.keys(namedLayouts) as name (name)}
        <span class="preset-chip">
          <button type="button" class="tint-button" data-size="sm" data-variant={activePreset === name ? 'primary' : 'ghost'} onclick={() => applyPreset(name)}>{name}</button>
          {#if name !== 'Watch Together' && name !== 'Dev Split'}
            <button type="button" class="tint-button" data-size="sm" data-variant="ghost" aria-label={`Delete layout ${name}`} onclick={() => removePreset(name)}>×</button>
          {/if}
        </span>
      {/each}
      <form class="save-form" onsubmit={(e) => { e.preventDefault(); saveCurrentPreset() }}>
        <input class="preset-input" type="text" aria-label="New layout name" placeholder="Save layout as…" bind:value={presetName} />
        <button type="submit" class="tint-button" data-size="sm" data-variant="secondary">Save</button>
      </form>
    </div>

    <div class="bar-group">
      <span class="bar-label">Actions</span>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={moveMediaToConversation}>Move Media → Conversation</button>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={moveMediaBackToSplit}>Split Media top</button>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={toggleMediaCollapse}>Collapse/Expand Media</button>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={toggleMediaMaximize}>Maximize/Restore Media</button>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={() => setConvTabs({ tabPresentation: windowGroup(layout, 'conversation')?.tabPresentation === 'icon' ? 'both' : 'icon' })}>Toggle right tabs</button>
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={() => setConvTabs({ tabPlacement: windowGroup(layout, 'conversation')?.tabPlacement === 'bottom' ? 'top' : 'bottom' })}>Flip tab edge</button>
    </div>
  </div>

  <div class="lifecycle-strip" role="status" aria-label="View mount counters">
    <span class="bar-label">Mount counts</span>
    {#each items as item (item.id)}
      <span class="mount-pill" data-mount-view={item.id} data-mount-count={mounts[item.id] ?? 0}>
        {item.id}: <strong>{mounts[item.id] ?? 0}</strong>
      </span>
    {/each}
    <span class="log-tail">{lifecycleLog[0] ?? 'ready'}</span>
  </div>

  <div class="comp-stage" bind:this={stageElement}>
    <div class="primary-surface" style={primaryStyle}>
      <div class="primary-card">
        <strong>Primary host surface</strong>
        <span>Resolved via <code>onPrimary</code> ({primaryRect ? `${Math.round(primaryRect.width)}×${Math.round(primaryRect.height)}` : 'measuring'})</span>
        <span>Media policy: <code>{visibilityPolicy}</code> · visible: <code>{String(mediaVisible)}</code></span>
      </div>
    </div>

    <WindowLayer {items} {layout} onLayoutChange={(next) => { layout = next }} compactBelow={580}
      onPrimary={(next) => { primaryRect = next }} onFrames={(next) => { frames = next }}>
      {#snippet content(id)}
        {#if id === 'media'}
          <div class="pane media-pane" use:trackMount={id}>
            <div class="video-wrap">
              <video bind:this={videoEl} autoplay playsinline muted class="video-el" data-media-video></video>
            </div>
            <div class="media-bar">
              <button type="button" class="tint-button" data-size="sm" data-variant="ghost" aria-label={userPlaying ? 'Pause video' : 'Play video'} onclick={() => { userPlaying = !userPlaying }}>
                {#if userPlaying}<Pause size={14} />{:else}<Play size={14} />{/if}
              </button>
              <button type="button" class="tint-button" data-size="sm" data-variant="ghost" aria-label={userMuted ? 'Unmute video' : 'Mute video'} onclick={() => { userMuted = !userMuted }}>
                {#if userMuted}<VolumeX size={14} />{:else}<Volume2 size={14} />{/if}
              </button>
              <span class="media-meta" data-media-status={mediaActualPlaying ? 'playing' : 'paused'} data-media-muted={String(mediaActualMuted)}>
                {mediaActualPlaying ? 'Playing' : 'Paused'} · {mediaTime.toFixed(1)}s
              </span>
              <select aria-label="Media visibility policy" class="policy-select" bind:value={visibilityPolicy}>
                <option value="keep-playing">Keep playing when hidden</option>
                <option value="pause-when-hidden">Pause when hidden</option>
                <option value="mute-when-collapsed">Mute when collapsed</option>
              </select>
            </div>
            <div class="queue-row" role="group" aria-label="Media queue">
              {#each queue as entry (entry.id)}
                <button type="button" class="queue-item" class:active={currentTrack === entry.id} onclick={() => { currentTrack = entry.id }}>
                  <span>{entry.title}</span><small>{entry.duration}</small>
                </button>
              {/each}
            </div>
          </div>
        {:else if id === 'editor'}
          <div class="pane editor-pane" use:trackMount={id}>
            <CodeEditor value={code} onValueChange={(next) => { code = next }} label="Composition demo editor" />
          </div>
        {:else if id === 'embed'}
          <div class="pane embed-pane" use:trackMount={id}>
            <iframe title="Stateful embedded frame" srcdoc={iframeDoc} class="embed-frame" data-composition-iframe></iframe>
          </div>
        {:else if id === 'canvas'}
          <div class="pane canvas-pane" use:trackMount={id}>
            <canvas bind:this={canvasEl} width="320" height="160" class="live-canvas"
              onclick={(e) => {
                const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect()
                pulses = [...pulses.slice(-5), { x: ((e.clientX - rect.left) / rect.width) * 320, y: ((e.clientY - rect.top) / rect.height) * 160, r: 16 }]
              }}></canvas>
            <div class="canvas-meta" data-canvas-frames={canvasFrames}>Live canvas · frame {canvasFrames} · click to add markers ({pulses.length})</div>
          </div>
        {:else if id === 'conversation'}
          <div class="pane conv-pane" use:trackMount={id}>
            <div class="conv-list">
              {#each messages as msg (msg.id)}
                <div class="conv-msg"><strong>{msg.author}</strong><span>{msg.text}</span></div>
              {/each}
            </div>
            <form class="conv-form" onsubmit={sendMessage}>
              <input type="text" aria-label="Conversation message" placeholder="Message survives every move…" bind:value={chatDraft} />
              <button type="submit" class="tint-button" data-size="sm" data-variant="primary">Send</button>
            </form>
          </div>
        {:else if id === 'inspector'}
          <div class="pane form-pane" use:trackMount={id}>
            <label class="field">
              <span>Session title</span>
              <input type="text" aria-label="Session title" bind:value={formNote} />
            </label>
            <label class="check-field">
              <input type="checkbox" bind:checked={formSync} />
              <span>Synchronize playback with channel</span>
            </label>
            <label class="field">
              <span>Stream quality</span>
              <select aria-label="Stream quality" bind:value={formQuality}>
                <option value="1080p">1080p60</option>
                <option value="720p">720p</option>
                <option value="auto">Auto</option>
              </select>
            </label>
          </div>
        {/if}
      {/snippet}
    </WindowLayer>
  </div>

  <details class="inspector-json">
    <summary>Inspect serialized WindowLayout JSON ({layout.groups.length} groups · mode: {mode})</summary>
    <pre>{JSON.stringify(layout, null, 2)}</pre>
  </details>
</section>

<style>
  .composition { padding: var(--tint-space-6); border-top: 1px solid var(--tint-border); display: flex; flex-direction: column; gap: var(--tint-space-3); }
  .comp-header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--tint-space-4); flex-wrap: wrap; }
  .comp-header h2 { margin: 0 0 var(--tint-space-1); }
  .comp-header p { margin: 0; max-width: 68ch; color: var(--tint-muted); }
  .comp-bar { display: flex; flex-wrap: wrap; gap: var(--tint-space-3); align-items: center; padding: var(--tint-space-2) var(--tint-space-3); border: 1px solid var(--tint-border); background: var(--tint-panel); }
  .bar-group { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-1); }
  .bar-label { font-size: var(--tint-font-size-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--tint-muted); margin-inline-end: var(--tint-space-1); }
  .preset-chip { display: inline-flex; align-items: center; }
  .save-form { display: inline-flex; align-items: center; gap: var(--tint-space-1); margin-inline-start: var(--tint-space-2); }
  .preset-input, .policy-select, .field input, .field select, .conv-form input {
    border: 1px solid var(--tint-border); background: var(--tint-surface); color: var(--tint-ink);
    padding: var(--tint-space-1) var(--tint-space-2); font: inherit; font-size: var(--tint-font-size-xs);
  }
  .lifecycle-strip { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-2); padding: var(--tint-space-2) var(--tint-space-3); border: 1px solid var(--tint-border); background: var(--tint-surface); font-size: var(--tint-font-size-xs); }
  .mount-pill { padding: 0.125rem var(--tint-space-2); border: 1px solid var(--tint-border); background: var(--tint-panel); }
  .log-tail { margin-inline-start: auto; color: var(--tint-muted); font-family: ui-monospace, monospace; }

  .comp-stage { position: relative; height: 34rem; border: 1px solid var(--tint-border); background: var(--tint-bg); overflow: hidden; }
  .primary-surface { position: absolute; display: grid; place-items: center; padding: var(--tint-space-3); box-sizing: border-box; background: linear-gradient(145deg, var(--tint-panel), var(--tint-bg)); }
  .primary-card { display: flex; flex-direction: column; gap: var(--tint-space-1); text-align: center; font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .primary-card strong { color: var(--tint-ink); font-size: var(--tint-font-size-sm); }

  .pane { height: 100%; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; min-height: 0; }
  .media-pane { background: var(--tint-surface); }
  .video-wrap { flex: 1 1 0; min-height: 0; background: var(--tint-bg); display: grid; place-items: center; overflow: hidden; }
  .video-el { width: 100%; height: 100%; object-fit: contain; display: block; }
  .media-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-1); padding: var(--tint-space-1) var(--tint-space-2); border-top: 1px solid var(--tint-border); background: var(--tint-panel); }
  .media-meta { font-size: var(--tint-font-size-xs); color: var(--tint-muted); font-family: ui-monospace, monospace; margin-inline-end: auto; }
  .queue-row { display: flex; gap: var(--tint-space-1); padding: var(--tint-space-1) var(--tint-space-2); border-top: 1px solid var(--tint-border); overflow-x: auto; }
  .queue-item { display: inline-flex; align-items: center; gap: var(--tint-space-2); border: 1px solid var(--tint-border); background: var(--tint-panel); color: var(--tint-ink); padding: var(--tint-space-1) var(--tint-space-2); font: inherit; font-size: var(--tint-font-size-xs); cursor: pointer; white-space: nowrap; }
  .queue-item.active { border-color: var(--tint-accent); background: var(--tint-accent-soft); }

  .editor-pane :global([data-tint-code-editor]) { height: 100%; min-height: 0; }
  .embed-frame { width: 100%; height: 100%; border: 0; display: block; }
  .canvas-pane { padding: var(--tint-space-2); gap: var(--tint-space-2); }
  .live-canvas { width: 100%; flex: 1 1 0; min-height: 0; border: 1px solid var(--tint-border); cursor: crosshair; }
  .canvas-meta { font-size: var(--tint-font-size-xs); color: var(--tint-muted); }

  .conv-pane { padding: var(--tint-space-2); gap: var(--tint-space-2); }
  .conv-list { flex: 1 1 0; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: var(--tint-space-2); }
  .conv-msg { display: flex; flex-direction: column; gap: 0.125rem; padding: var(--tint-space-2); border: 1px solid var(--tint-border); background: var(--tint-panel); font-size: var(--tint-font-size-xs); }
  .conv-form { display: flex; gap: var(--tint-space-1); }
  .conv-form input { flex: 1 1 0; min-width: 0; }

  .form-pane { padding: var(--tint-space-3); gap: var(--tint-space-3); }
  .field { display: flex; flex-direction: column; gap: var(--tint-space-1); font-size: var(--tint-font-size-xs); }
  .check-field { display: flex; align-items: center; gap: var(--tint-space-2); font-size: var(--tint-font-size-xs); }

  .inspector-json { border: 1px solid var(--tint-border); background: var(--tint-panel); padding: var(--tint-space-2) var(--tint-space-3); }
  .inspector-json summary { cursor: pointer; font-size: var(--tint-font-size-xs); font-weight: 600; color: var(--tint-muted); }
  .inspector-json pre { margin: var(--tint-space-2) 0 0; max-height: 16rem; overflow: auto; font-size: var(--tint-font-size-xs); font-family: ui-monospace, monospace; }
</style>
