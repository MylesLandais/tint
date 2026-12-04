// Browser-only VRM renderer behind AvatarStage. Loaded with a dynamic import so
// three.js stays out of bundles that never mount a stage. It executes the
// director's effects; it never decides what to play.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { createVRMAnimationClip, VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation'
import type { AvatarClip } from '../../../core/avatar'

export type AvatarFraming = 'portrait' | 'full'

const FIXED_STEP = 1 / 60

async function fetchVerified(url: string, sha256: string | undefined, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: 'same-origin', signal })
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`)
  const bytes = await response.arrayBuffer()
  if (sha256) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const actual = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
    if (actual !== sha256.toLowerCase()) throw new Error(`The content of ${url} does not match its catalog hash.`)
  }
  return bytes
}

export class AvatarEngine {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 30)
  private readonly renderer: THREE.WebGLRenderer
  private readonly clock = new THREE.Clock(false)
  private controls: OrbitControls | null = null
  private vrm: VRM | null = null
  private mixer: THREE.AnimationMixer | null = null
  private action: THREE.AnimationAction | null = null
  private readonly clips = new Map<string, THREE.AnimationClip>()
  private readonly pending = new Map<string, Promise<THREE.AnimationClip>>()
  private loadRequest = 0
  private accumulator = 0
  private frame = 0
  private visible = true
  private paused = false
  private framing: AvatarFraming = 'portrait'
  private readonly resizeObserver: ResizeObserver
  private readonly intersection: IntersectionObserver
  private readonly abort = new AbortController()
  private readonly onVisibility = () => this.schedule()

  /** Called with a clip id when a one-shot clip reaches its end. */
  onFinished: (clip: string) => void = () => {}

  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setClearColor(0x000000, 0)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x5a5f66, 2.2))
    const key = new THREE.DirectionalLight(0xffffff, 2)
    key.position.set(-1.5, 3.5, 2.5)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0xffffff, 0.9)
    rim.position.set(2, 2.5, -2)
    this.scene.add(rim)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.intersection = new IntersectionObserver(([entry]) => { this.visible = entry?.isIntersecting ?? true; this.schedule() })
    this.intersection.observe(canvas)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.resize()
  }

  setInteractive(enabled: boolean) {
    if (enabled && !this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas)
      this.controls.enableDamping = true
      this.controls.enablePan = false
      this.controls.minDistance = 0.5
      this.controls.maxDistance = 5
      this.frameAvatar()
    } else if (!enabled && this.controls) {
      this.controls.dispose()
      this.controls = null
      this.frameAvatar()
    }
  }

  setFraming(framing: AvatarFraming) {
    this.framing = framing
    this.frameAvatar()
  }

  setPaused(paused: boolean) {
    this.paused = paused
    this.schedule()
  }

  /** Load a model. A newer call supersedes an older one still in flight. */
  async loadModel(url: string, sha256?: string): Promise<void> {
    const request = ++this.loadRequest
    const bytes = await fetchVerified(url, sha256, this.abort.signal)
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))
    const gltf = await loader.parseAsync(bytes, '')
    const vrm = gltf.userData.vrm as VRM | undefined
    if (!vrm?.humanoid.getRawBoneNode('hips')) {
      VRMUtils.deepDispose(gltf.scene)
      throw new Error('The model is not a VRM humanoid.')
    }
    if (request !== this.loadRequest) {
      VRMUtils.deepDispose(gltf.scene)
      throw new DOMException('A newer model load superseded this one.', 'AbortError')
    }
    VRMUtils.rotateVRM0(vrm)
    vrm.scene.traverse((node) => { if ((node as THREE.SkinnedMesh).isSkinnedMesh) node.frustumCulled = false })
    this.replaceModel(vrm)
  }

  private replaceModel(vrm: VRM) {
    if (this.vrm) {
      this.mixer?.stopAllAction()
      this.scene.remove(this.vrm.scene)
      VRMUtils.deepDispose(this.vrm.scene)
    }
    this.vrm = vrm
    this.clips.clear()
    this.pending.clear()
    this.action = null
    this.mixer = new THREE.AnimationMixer(vrm.scene)
    this.mixer.addEventListener('finished', (event) => {
      const clip = (event as unknown as { action: THREE.AnimationAction }).action.getClip().name
      this.onFinished(clip)
    })
    this.scene.add(vrm.scene)
    this.restPose()
    vrm.update(0)
    vrm.springBoneManager?.setInitState()
    this.frameAvatar()
    this.schedule()
  }

  /** Fetch and retarget a clip onto the current model. Cached per model. */
  private clip(clip: AvatarClip): Promise<THREE.AnimationClip> {
    const cached = this.clips.get(clip.id)
    if (cached) return Promise.resolve(cached)
    const inflight = this.pending.get(clip.id)
    if (inflight) return inflight
    const vrm = this.vrm
    if (!vrm) return Promise.reject(new Error('No model is loaded.'))
    const promise = (async () => {
      const bytes = await fetchVerified(clip.url, clip.sha256, this.abort.signal)
      const loader = new GLTFLoader()
      loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
      const gltf = await loader.parseAsync(bytes, '')
      const animation = (gltf.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0]
      if (!animation) throw new Error(`${clip.url} has no VRM animation.`)
      const result = createVRMAnimationClip(animation, vrm)
      result.name = clip.id
      if (this.vrm === vrm) this.clips.set(clip.id, result)
      return result
    })()
    this.pending.set(clip.id, promise)
    void promise.finally(() => this.pending.delete(clip.id)).catch(() => {})
    return promise
  }

  /** Warm the cache so the first performance does not wait on the network. */
  preload(clip: AvatarClip) {
    void this.clip(clip).catch(() => {})
  }

  async play(clip: AvatarClip, loop: boolean, fadeSeconds: number): Promise<void> {
    const animation = await this.clip(clip)
    if (!this.mixer) return
    const next = this.mixer.clipAction(animation)
    next.reset()
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
    next.clampWhenFinished = !loop
    next.enabled = true
    next.setEffectiveWeight(1)
    if (this.action && this.action !== next) next.crossFadeFrom(this.action, fadeSeconds, false)
    next.play()
    this.action = next
    this.schedule()
  }

  /** Fade to the rest pose (arms down) with no clip playing. */
  rest(fadeSeconds: number) {
    const previous = this.action
    this.action = null
    if (previous) {
      previous.fadeOut(fadeSeconds)
      window.setTimeout(() => { if (this.action !== previous) previous.stop() }, fadeSeconds * 1000)
    }
    this.schedule()
  }

  private restPose() {
    const humanoid = this.vrm?.humanoid
    if (!humanoid) return
    humanoid.resetNormalizedPose()
    humanoid.getNormalizedBoneNode('leftUpperArm')?.rotation.set(0, 0, -1.2)
    humanoid.getNormalizedBoneNode('rightUpperArm')?.rotation.set(0, 0, 1.2)
  }

  private frameAvatar() {
    // World matrices must be current, or every bone reads as the origin.
    this.vrm?.scene.updateMatrixWorld(true)
    const head = this.vrm?.humanoid.getRawBoneNode('head')
    const measured = head ? head.getWorldPosition(new THREE.Vector3()).y : 0
    const headY = measured > 0.2 ? measured : 1.4
    const portrait = this.framing === 'portrait'
    // Full framing leaves headroom for raised arms (waves, cheers, flips).
    const target = new THREE.Vector3(0, portrait ? headY - 0.05 : headY * 0.6, 0)
    const distance = portrait ? 1.1 : headY * 2.9
    this.camera.position.set(0, target.y + (portrait ? 0.05 : 0.1), distance)
    this.camera.lookAt(target)
    if (this.controls) {
      this.controls.target.copy(target)
      this.controls.update()
    }
    this.render()
  }

  private resize() {
    const { width, height } = this.canvas.getBoundingClientRect()
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.render()
  }

  private get running() {
    return this.visible && !document.hidden && !this.paused && Boolean(this.vrm)
  }

  private schedule() {
    if (this.running && !this.frame) {
      this.clock.start()
      this.frame = requestAnimationFrame(this.tick)
    } else if (!this.running) {
      cancelAnimationFrame(this.frame)
      this.frame = 0
      this.clock.stop()
      this.render()
    }
  }

  private readonly tick = () => {
    this.frame = 0
    if (!this.running) return
    this.accumulator += Math.min(this.clock.getDelta(), 0.25)
    while (this.accumulator >= FIXED_STEP) {
      if (!this.action) this.restPose()
      this.mixer?.update(FIXED_STEP)
      this.vrm?.update(FIXED_STEP)
      this.accumulator -= FIXED_STEP
    }
    this.controls?.update()
    this.render()
    this.frame = requestAnimationFrame(this.tick)
  }

  private render() {
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.abort.abort()
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.intersection.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.controls?.dispose()
    this.mixer?.stopAllAction()
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene)
    this.renderer.dispose()
  }
}
