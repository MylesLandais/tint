// Browser-only VRM renderer behind AvatarStage. Loaded with a dynamic import so
// three.js stays out of bundles that never mount a stage. It executes the
// director's effects; it never decides what to play.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  VRMLoaderPlugin, VRMSpringBoneColliderHelper, VRMSpringBoneJointHelper, VRMUtils, type VRM,
} from '@pixiv/three-vrm'
import { createVRMAnimationClip, VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation'
import {
  AvatarFaceController, faceExpressionWrites, type AvatarClip, type AvatarMood, type SpeechBands,
} from '../../../core/avatar'
import { speechTap, type SpeechTap } from './speech'

/** `portrait`: head and shoulders; `bust`: head to waist; `full`: the whole body. */
export type AvatarFraming = 'portrait' | 'bust' | 'full'

const FIXED_STEP = 1 / 60

/** Read-only view of the face weights the engine wrote, for browser tests. */
export type AvatarFaceProbe = {
  expressions: Record<string, number>
  speaking: boolean
  mood: AvatarMood
  /** World positions of a few humanoid bones, for pose and physics checks. */
  bones: Record<string, [number, number, number]>
  /** Bones whose last skinning matrix was not finite; normally empty. */
  nonFiniteBones: string[]
}

/**
 * Developer inspection of a loaded model (Character Studio). None of it is
 * persisted or sent anywhere; it changes only what this stage draws.
 * - `expressions` pins weights that win over the procedural face.
 * - `springResponse` scales authored spring stiffness and drag by joint-bone
 *   name prefix, such as `hair`, `skirt`, `pendant` or `breast` (1 = authored).
 */
export type AvatarInspection = {
  wireframe?: boolean
  skeleton?: boolean
  springs?: boolean
  /**
   * `studio` is the product light. `neutral` is flat, even light for judging
   * materials and texture. `broadcast` is a warm key, cool fill and strong rim
   * for presentation checks.
   */
  lighting?: AvatarLighting
  /** Camera turn around the subject in degrees (0 = front, 90 = her left side). */
  view?: number
  expressions?: Readonly<Record<string, number>>
  springResponse?: Readonly<Record<string, number>>
}

export type AvatarLighting = 'studio' | 'neutral' | 'broadcast'

const LIGHTING: Record<AvatarLighting, {
  sky: number; ground: number; ambient: number
  key: [number, number, [number, number, number]]; fill: [number, number, [number, number, number]]; rim: [number, number, [number, number, number]]
}> = {
  studio: { sky: 0xffffff, ground: 0x5a5f66, ambient: 2.2, key: [0xffffff, 2, [-1.5, 3.5, 2.5]], fill: [0xffffff, 0, [2, 1.5, 2]], rim: [0xffffff, 0.9, [2, 2.5, -2]] },
  neutral: { sky: 0xffffff, ground: 0xb4b4b4, ambient: 1.6, key: [0xffffff, 1.4, [0, 1.6, 3]], fill: [0xffffff, 0, [2, 1.5, 2]], rim: [0xffffff, 0, [2, 2.5, -2]] },
  broadcast: { sky: 0xdfe6ff, ground: 0x2a2433, ambient: 1.1, key: [0xffe2c4, 2.6, [-1.8, 2.6, 2.2]], fill: [0xb9c8ff, 0.9, [2.2, 1.2, 1.8]], rim: [0xffffff, 2.2, [1.2, 2.2, -2.4]] },
}

/** What a loaded model offers for inspection. */
export type AvatarModelInfo = { expressions: string[]; springGroups: string[]; joints: number; colliders: number }

declare global {
  // Test harnesses opt in by defining this array before the stage mounts.
  var __tintAvatarProbes: Array<() => AvatarFaceProbe> | undefined
}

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
  private readonly face = new AvatarFaceController()
  private readonly gazeTarget = new THREE.Object3D()
  private speech: SpeechTap | null = null
  private mood: AvatarMood = 'neutral'
  private moodIntensity = 1
  private reducedMotion = false
  // Expression names the current model defines, and those its VRM 0 moods
  // close the eyes with (VRM 1 models declare that through overrideBlink).
  private expressions = new Set<string>()
  private manualEyeOwners: AvatarMood[] = []
  // Expressions the playing clip animates; the face leaves them alone.
  private clipExpressions = new Set<string>()
  private readonly written: Record<string, number> = {}
  private probe: (() => AvatarFaceProbe) | null = null
  private inspection: AvatarInspection = {}
  private readonly ambient = new THREE.HemisphereLight()
  private readonly keyLight = new THREE.DirectionalLight()
  private readonly fillLight = new THREE.DirectionalLight()
  private readonly rimLight = new THREE.DirectionalLight()
  private lighting: AvatarLighting = 'studio'
  private view = 0
  private helpers: THREE.Object3D[] = []
  private authoredSprings = new Map<object, { stiffness: number; drag: number }>()
  onModelInfo: (info: AvatarModelInfo) => void = () => {}

  /** Called with a clip id when a one-shot clip reaches its end. */
  onFinished: (clip: string) => void = () => {}

  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setClearColor(0x000000, 0)
    this.scene.add(this.ambient, this.keyLight, this.fillLight, this.rimLight)
    this.applyLighting('studio')
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.intersection = new IntersectionObserver(([entry]) => { this.visible = entry?.isIntersecting ?? true; this.schedule() })
    this.intersection.observe(canvas)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.scene.add(this.gazeTarget)
    if (globalThis.__tintAvatarProbes) {
      this.probe = () => ({
        expressions: { ...this.written }, speaking: Boolean(this.speech?.audible), mood: this.mood, bones: this.boneProbe(),
        nonFiniteBones: this.nonFiniteBones(),
      })
      globalThis.__tintAvatarProbes.push(this.probe)
    }
    this.resize()
  }

  /** Drive the mouth from what this element plays; `null` stops lip sync, not playback. */
  setSpeech(element: HTMLMediaElement | null) {
    this.speech = element ? speechTap(element) : null
  }

  /** Hold a mood until the next call; `neutral` clears it. */
  setMood(mood: AvatarMood, intensity = 1) {
    this.mood = mood
    this.moodIntensity = intensity
    this.face.mood.setMood(mood, intensity)
  }

  /** Reduced motion keeps blinking and eye contact but stops eye darts. */
  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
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
    this.clipExpressions = new Set()
    for (const key of Object.keys(this.written)) delete this.written[key]
    const manager = vrm.expressionManager
    this.expressions = new Set(manager?.expressions.map((expression) => expression.expressionName) ?? [])
    // VRoid's VRM 0 "Joy" closes the eyes but declares no blink override.
    this.manualEyeOwners = vrm.meta.metaVersion === '0' && manager?.getExpression('happy')?.overrideBlink === 'none'
      ? ['happy']
      : []
    this.face.reset()
    this.face.mood.setMood(this.mood, this.moodIntensity)
    if (vrm.lookAt) vrm.lookAt.target = this.gazeTarget
    this.mixer = new THREE.AnimationMixer(vrm.scene)
    this.mixer.addEventListener('finished', (event) => {
      const clip = (event as unknown as { action: THREE.AnimationAction }).action.getClip().name
      this.onFinished(clip)
    })
    this.scene.add(vrm.scene)
    this.authoredSprings.clear()
    for (const joint of vrm.springBoneManager?.joints ?? []) {
      this.authoredSprings.set(joint, { stiffness: joint.settings.stiffness, drag: joint.settings.dragForce })
    }
    this.applyInspection()
    this.onModelInfo(this.modelInfo())
    this.restPose()
    vrm.update(0)
    vrm.springBoneManager?.setInitState()
    this.frameAvatar()
    this.schedule()
  }

  /** Bones whose skinning matrix is not finite in any skinned mesh (drawn as nothing). */
  private nonFiniteBones(): string[] {
    const bad = new Set<string>()
    this.vrm?.scene.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      const { bones, boneMatrices } = mesh.skeleton
      if (!boneMatrices) return
      bones.forEach((bone, index) => {
        for (let k = 0; k < 16; k++) {
          if (!Number.isFinite(boneMatrices[index * 16 + k])) { bad.add(bone.name); break }
        }
      })
    })
    return [...bad]
  }

  private boneProbe(): Record<string, [number, number, number]> {
    const out: Record<string, [number, number, number]> = {}
    const humanoid = this.vrm?.humanoid
    for (const name of ['hips', 'head', 'leftFoot', 'rightFoot', 'leftToes', 'leftHand'] as const) {
      const node = humanoid?.getRawBoneNode(name)
      if (node) out[name] = node.getWorldPosition(new THREE.Vector3()).toArray() as [number, number, number]
    }
    for (const joint of this.vrm?.springBoneManager?.joints ?? []) {
      const group = springGroup(joint.bone.name)
      if (!(group in out) && joint.child) out[group] = joint.child.getWorldPosition(new THREE.Vector3()).toArray() as [number, number, number]
    }
    return out
  }

  private applyLighting(profile: AvatarLighting) {
    const light = LIGHTING[profile]
    this.lighting = profile
    this.ambient.color.set(light.sky)
    this.ambient.groundColor.set(light.ground)
    this.ambient.intensity = light.ambient
    for (const [target, [colour, intensity, position]] of [
      [this.keyLight, light.key], [this.fillLight, light.fill], [this.rimLight, light.rim],
    ] as const) {
      target.color.set(colour)
      target.intensity = intensity
      target.position.set(...position)
    }
  }

  setInspection(inspection: AvatarInspection) {
    const reframe = (inspection.view ?? 0) !== this.view
    this.inspection = inspection
    if ((inspection.lighting ?? 'studio') !== this.lighting) this.applyLighting(inspection.lighting ?? 'studio')
    this.view = inspection.view ?? 0
    if (reframe) this.frameAvatar()
    this.applyInspection()
    if (!this.running) this.render()
  }

  private modelInfo(): AvatarModelInfo {
    const joints = [...(this.vrm?.springBoneManager?.joints ?? [])]
    const groups = new Set(joints.map((joint) => springGroup(joint.bone.name)))
    return {
      expressions: [...this.expressions].sort(),
      springGroups: [...groups].sort(),
      joints: joints.length,
      colliders: this.vrm?.springBoneManager?.colliders.length ?? 0,
    }
  }

  private applyInspection() {
    for (const helper of this.helpers) {
      helper.removeFromParent()
      ;(helper as unknown as { dispose?: () => void }).dispose?.()
    }
    this.helpers = []
    const vrm = this.vrm
    if (!vrm) return
    const { wireframe = false, skeleton = false, springs = false, springResponse = {} } = this.inspection
    vrm.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if ('wireframe' in material) (material as THREE.MeshBasicMaterial).wireframe = wireframe
      }
    })
    if (skeleton) {
      const helper = new THREE.SkeletonHelper(vrm.scene)
      this.scene.add(helper)
      this.helpers.push(helper)
    }
    const manager = vrm.springBoneManager
    if (springs && manager) {
      for (const joint of manager.joints) this.helpers.push(addTo(this.scene, new VRMSpringBoneJointHelper(joint)))
      for (const collider of manager.colliders) this.helpers.push(addTo(this.scene, new VRMSpringBoneColliderHelper(collider)))
    }
    for (const [joint, authored] of this.authoredSprings) {
      const spring = joint as { bone: THREE.Object3D; settings: { stiffness: number; dragForce: number } }
      const scale = springResponse[springGroup(spring.bone.name)] ?? 1
      // Lower response means stiffer and more damped: scale the motion, not the rest.
      spring.settings.stiffness = authored.stiffness / Math.max(0.05, scale)
      spring.settings.dragForce = Math.min(1, authored.drag / Math.max(0.05, scale))
    }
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
    this.clipExpressions = this.expressionsAnimatedBy(animation)
    this.schedule()
  }

  private expressionsAnimatedBy(animation: THREE.AnimationClip): Set<string> {
    const manager = this.vrm?.expressionManager
    const owned = new Set<string>()
    if (!manager) return owned
    const tracks = new Set(animation.tracks.map((track) => track.name))
    for (const name of this.expressions) {
      const track = manager.getExpressionTrackName(name)
      if (track && tracks.has(track)) owned.add(name)
    }
    return owned
  }

  /** Fade to the rest pose (arms down) with no clip playing. */
  rest(fadeSeconds: number) {
    const previous = this.action
    this.action = null
    this.clipExpressions = new Set()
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
    // Full framing leaves headroom for raised arms (waves, cheers, flips).
    const shot = {
      portrait: { y: headY - 0.05, distance: 1.1, lift: 0.05 },
      bust: { y: headY - 0.28, distance: 1.9, lift: 0.08 },
      full: { y: headY * 0.6, distance: headY * 2.9, lift: 0.1 },
    }[this.framing]
    const target = new THREE.Vector3(0, shot.y, 0)
    const turn = THREE.MathUtils.degToRad(this.view)
    this.camera.position.set(Math.sin(turn) * shot.distance, target.y + shot.lift, Math.cos(turn) * shot.distance)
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
    // One audio sample per rendered frame, reused by any catch-up steps.
    const speech = this.speech?.sample() ?? null
    while (this.accumulator >= FIXED_STEP) {
      if (!this.action) this.restPose()
      this.mixer?.update(FIXED_STEP)
      this.applyFace(FIXED_STEP, speech)
      this.vrm?.update(FIXED_STEP)
      this.accumulator -= FIXED_STEP
    }
    this.controls?.update()
    this.render()
    this.frame = requestAnimationFrame(this.tick)
  }

  /**
   * Write the procedural face after the clip and before the VRM resolves its
   * expressions. Ownership rules live in `faceExpressionWrites`.
   */
  private applyFace(delta: number, speech: SpeechBands | null) {
    const vrm = this.vrm
    const manager = vrm?.expressionManager
    if (!vrm || !manager) return
    const state = this.face.update(delta, {
      speech, reducedMotion: this.reducedMotion, manualEyeOwners: this.manualEyeOwners,
    })
    for (const [name, weight] of Object.entries(faceExpressionWrites(state, this.expressions, this.clipExpressions))) {
      manager.setValue(name, weight)
      this.written[name] = weight
    }
    for (const [name, weight] of Object.entries(this.inspection.expressions ?? {})) {
      if (!this.expressions.has(name)) continue
      manager.setValue(name, weight)
      this.written[name] = weight
    }
    if (vrm.lookAt) this.placeGaze(state.gaze)
  }

  /** Put the gaze target in front of the camera, offset by small eye darts. */
  private placeGaze(gaze: { yaw: number; pitch: number }) {
    const head = this.vrm?.humanoid.getNormalizedBoneNode('head')
    const origin = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.4, 0)
    const distance = Math.max(0.3, this.camera.position.distanceTo(origin))
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    this.gazeTarget.position.copy(this.camera.position)
      .addScaledVector(right, Math.tan(gaze.yaw) * distance)
      .addScaledVector(up, Math.tan(gaze.pitch) * distance)
    this.gazeTarget.updateMatrixWorld()
  }

  private render() {
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    for (const helper of this.helpers) helper.removeFromParent()
    if (this.probe && globalThis.__tintAvatarProbes) {
      const index = globalThis.__tintAvatarProbes.indexOf(this.probe)
      if (index >= 0) globalThis.__tintAvatarProbes.splice(index, 1)
    }
    this.speech = null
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

/** Spring group of a joint bone: its name up to the first `_` or digit. */
export function springGroup(boneName: string): string {
  return boneName.toLowerCase().match(/^[a-z]+/)?.[0] ?? boneName
}

function addTo(scene: THREE.Scene, helper: THREE.Object3D): THREE.Object3D {
  scene.add(helper)
  return helper
}
