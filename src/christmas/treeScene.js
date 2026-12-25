import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three'

/** Debe coincidir con la media query vertical de christmas.css. */
const PORTRAIT_QUERY = '(max-width: 720px) and (orientation: portrait)'

const TREE_HEIGHT = 4.1
const FIRST_BRANCH = 0.62
const BASE_LENGTH = 1.66
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
/** Segundos que tarda en armarse todo el árbol, estrella incluida. */
const BUILD_TIME = 5.6
const SPIN_SPEED = 0.22
const FOV = 30

const UP = new Vector3(0, 1, 0)

const lerp = (a, b, t) => a + (b - a) * t
const clamp01 = v => Math.min(Math.max(v, 0), 1)

/** Crece de 0 a 1 pasándose un poco al final, como un resorte suave. */
function ease(value) {
  const x = clamp01(value) - 1
  return x <= -1 ? 0 : 1 + 2.1 * x ** 3 + 1.1 * x ** 2
}

/** Aleatorio con semilla: el árbol queda igual en cada visita. */
function seededRandom(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let n = Math.imul(state ^ (state >>> 15), 1 | state)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

/* ---------------------------------------------------------------- Silueta */

/** Todo se ubica con `t`: 0 es la rama más baja y 1 la punta. */
const branchHeight = t => lerp(FIRST_BRANCH, TREE_HEIGHT - 0.12, t)
const branchLength = t => BASE_LENGTH * (1 - t) ** 0.88 + 0.16
const branchTilt = t => lerp(-0.14, 0.85, t ** 1.5)

function surfacePoint(t, angle, reach = 1) {
  const length = branchLength(t) * reach
  const tilt = branchTilt(t)
  const radius = Math.cos(tilt) * length
  return new Vector3(
    Math.cos(angle) * radius,
    branchHeight(t) + Math.sin(tilt) * length,
    -Math.sin(angle) * radius
  )
}

/* ----------------------------------------------------------------- Ramas */

/** Una rama de largo `length` sobre +X: tallo, ramitas y agujas (un triángulo por aguja). */
function createBranchGeometry(length, density, random) {
  const positions = []
  const normals = []
  const colors = []
  const woodColor = new Color('#3a2416')
  const needleBase = new Color('#0b2417')
  const needleTip = new Color('#3b6b3d')
  const shade = new Color()

  const pushTriangle = (points, normal, tones) => {
    points.forEach((point, i) => {
      positions.push(point.x, point.y, point.z)
      normals.push(normal.x, normal.y, normal.z)
      colors.push(tones[i].r, tones[i].g, tones[i].b)
    })
  }

  const addTwig = (from, to, thickness) => {
    const axis = to.clone().sub(from)
    const size = axis.length()
    axis.normalize()
    const side = new Vector3().crossVectors(axis, UP).normalize()
    const lift = new Vector3().crossVectors(side, axis).normalize()

    for (const across of [side, lift]) {
      const offset = across.clone().multiplyScalar(thickness)
      pushTriangle([from.clone().add(offset), from.clone().sub(offset), to], UP, [woodColor, woodColor, woodColor])
    }

    const count = Math.ceil(size * density)
    for (let i = 0; i < count; i++) {
      const root = from.clone().lerp(to, (i + random()) / count)
      const around = random() * Math.PI * 2
      const radial = side.clone().multiplyScalar(Math.cos(around)).addScaledVector(lift, Math.sin(around))
      const direction = axis.clone().multiplyScalar(0.75).addScaledVector(radial, 0.8).normalize()
      const tip = root.clone().addScaledVector(direction, lerp(0.075, 0.125, random()))
      const width = new Vector3().crossVectors(direction, radial).normalize().multiplyScalar(0.0052)
      // Más oscuro cerca del tronco: da profundidad sin calcular sombras.
      const light = lerp(0.22, 1, clamp01(root.x / length) ** 1.3) * lerp(0.7, 1.25, random())
      const base = shade.copy(needleBase).multiplyScalar(light).clone()
      const end = shade.copy(needleTip).multiplyScalar(light).clone()
      const normal = radial.clone().addScaledVector(UP, 0.7).normalize()
      pushTriangle([root.clone().add(width), root.clone().sub(width), tip], normal, [base, base, end])
    }
  }

  const stemAt = s => new Vector3(length * s, length * 0.2 * (s * s - s), 0)
  const segments = 5
  for (let i = 0; i < segments; i++) {
    addTwig(stemAt(i / segments), stemAt((i + 1) / segments), 0.014 * (1 - i / segments) + 0.004)
  }

  const twigs = Math.round(5 + length * 8)
  for (let i = 0; i < twigs; i++) {
    const s = lerp(0.16, 0.93, i / (twigs - 1))
    const side = i % 2 ? 1 : -1
    const angle = lerp(1.05, 0.6, s) + (random() - 0.5) * 0.2
    const reach = length * 0.4 * (1 - s) ** 0.7 + 0.1
    const start = stemAt(s)
    const end = start.clone().add(
      new Vector3(Math.cos(angle) * reach, (random() - 0.45) * 0.22 * reach, Math.sin(angle) * reach * side)
    )
    addTwig(start, end, 0.005)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  return geometry
}

/**
 * Conjunto de copias de una pieza en el que cada una crece con su propio retraso.
 * `items`: { position, quaternion, scale, delay, duration, color? }
 */
function createGrowingInstances(geometry, material, items) {
  const mesh = new InstancedMesh(geometry, material, items.length)
  mesh.frustumCulled = false
  const matrix = new Matrix4()
  const scale = new Vector3()
  items.forEach((item, i) => item.color && mesh.setColorAt(i, item.color))

  const update = time => {
    items.forEach((item, i) => {
      const s = ease((time - item.delay) / item.duration)
      matrix.compose(item.position, item.quaternion, scale.setScalar(s * item.scale))
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

function createBranches(random, lowPower) {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const density = lowPower ? 130 : 210
  // Tres tamaños de rama, para que las agujas midan casi lo mismo en todo el árbol.
  const sizes = [1.55, 0.95, 0.45].map(length => ({ length, items: [] }))
  const total = 215

  for (let i = 0; i < total; i++) {
    // El exponente junta más ramas abajo, donde hay más superficie que cubrir.
    const t = (i / (total - 1)) ** 1.25
    const length = branchLength(t) * lerp(0.72, 1.08, random())
    const size = sizes.reduce((best, s) => (Math.abs(s.length - length) < Math.abs(best.length - length) ? s : best))
    const yaw = new Quaternion().setFromAxisAngle(UP, i * GOLDEN_ANGLE + (random() - 0.5) * 0.3)
    const pitch = new Quaternion().setFromAxisAngle(
      new Vector3(0, 0, 1),
      branchTilt(t) + (random() - 0.5) * 0.16
    )
    const roll = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (random() - 0.5) * 0.7)
    size.items.push({
      position: new Vector3(0, branchHeight(t), 0),
      quaternion: yaw.multiply(pitch).multiply(roll),
      scale: length / size.length,
      delay: 0.25 + t * 2.7 + random() * 0.25,
      duration: 1.1,
      color: new Color().setHSL(0.36, 0.1, lerp(0.72, 0.95, random()))
    })
  }

  return sizes.map(size =>
    createGrowingInstances(createBranchGeometry(size.length, density, random), material, size.items)
  )
}

/* ---------------------------------------------------------------- Esferas */

function createOrnaments(random) {
  const palette = ['#c4101c', '#c4101c', '#a80c18', '#d98a12', '#e8a02a'].map(c => new Color(c))
  const balls = []
  const caps = []
  const straight = new Quaternion()

  for (let i = 0; i < 400 && balls.length < 40; i++) {
    const t = 0.02 + random() * 0.84
    const radius = lerp(0.115, 0.07, t) * lerp(0.85, 1.1, random())
    const position = surfacePoint(t, random() * Math.PI * 2, 0.98)
    position.y -= radius * 1.1
    if (balls.some(ball => ball.position.distanceTo(position) < lerp(0.72, 0.36, t))) continue

    const delay = 1.35 + t * 2.7 + random() * 0.3
    const color = palette[Math.floor(random() * palette.length)]
    balls.push({ position, quaternion: straight, scale: radius, delay, duration: 0.8, color })
    const capPosition = position.clone().addScaledVector(UP, radius * 1.05)
    caps.push({ position: capPosition, quaternion: straight, scale: radius, delay, duration: 0.8 })
  }

  return [
    createGrowingInstances(
      new SphereGeometry(1, 28, 20),
      new MeshStandardMaterial({ metalness: 0.55, roughness: 0.16 }),
      balls
    ),
    createGrowingInstances(
      new CylinderGeometry(0.22, 0.25, 0.26, 12),
      new MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.3 }),
      caps
    )
  ]
}

/* ------------------------------------------------------- Guirnalda de luces */

const LIGHT_VERTEX = /* glsl */ `
  attribute vec3 tint;
  attribute vec2 seed; // x: fase del parpadeo, y: momento en que enciende
  uniform float clock;
  uniform float pointScale;
  uniform float size;
  varying vec3 vTint;
  varying float vPower;
  void main() {
    float on = smoothstep(0.0, 0.5, clock - seed.y);
    float twinkle = 0.72 + 0.28 * sin(clock * (1.4 + fract(seed.x * 7.3) * 2.4) + seed.x * 6.2831);
    vTint = tint;
    vPower = on * twinkle;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    // Un poco hacia la cámara, para que el cable no tape el foco.
    gl_Position = projectionMatrix * (view + vec4(0.0, 0.0, 0.05, 0.0));
    gl_PointSize = size * on * (0.8 + 0.2 * twinkle) * pointScale / -view.z;
  }
`

const LIGHT_FRAGMENT = /* glsl */ `
  uniform float core;
  uniform float intensity;
  varying vec3 vTint;
  varying float vPower;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float halo = pow(max(1.0 - d, 0.0), 2.6);
    float bulb = smoothstep(0.24, 0.12, d) * core;
    vec3 color = (vTint * halo * 0.42 + mix(vTint, vec3(1.0, 0.9, 0.7), 0.6) * bulb * 1.3) * vPower * intensity;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

function createGarland(random, uniforms) {
  const turns = 6.4
  const pointAt = s => {
    const t = lerp(0.015, 0.94, s ** 0.86)
    return surfacePoint(t, s * turns * Math.PI * 2, 1.03)
  }

  const curve = new CatmullRomCurve3(Array.from({ length: 160 }, (_, i) => pointAt(i / 159)))
  const wire = new Mesh(
    new TubeGeometry(curve, 420, 0.005, 4),
    new MeshLambertMaterial({ color: '#0b2415' })
  )

  const count = 175
  const positions = new Float32Array(count * 3)
  const tints = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 2)
  const palette = ['#ff9a2e', '#ffab45', '#ff8a1c', '#ffbd66', '#ff3a22'].map(c => new Color(c))
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1)
    curve.getPointAt(s).toArray(positions, i * 3)
    const tint = palette[random() < 0.1 ? 4 : Math.floor(random() * 4)]
    tint.toArray(tints, i * 3)
    seeds[i * 2] = random()
    seeds[i * 2 + 1] = 1.5 + s * 3
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('tint', new BufferAttribute(tints, 3))
  geometry.setAttribute('seed', new BufferAttribute(seeds, 2))

  const createLights = (size, core, intensity, depthTest) => {
    const lights = new Points(
      geometry,
      new ShaderMaterial({
        vertexShader: LIGHT_VERTEX,
        fragmentShader: LIGHT_FRAGMENT,
        uniforms: { ...uniforms, size: { value: size }, core: { value: core }, intensity: { value: intensity } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        depthTest
      })
    )
    lights.frustumCulled = false
    return lights
  }

  const lights = createLights(0.24, 1, 1, true)
  // Las mismas luces de cabeza, grandes y borrosas: el reflejo cálido sobre el piso.
  const reflection = createLights(0.8, 0, 0.022, false)
  reflection.scale.y = -0.42
  reflection.renderOrder = -1

  const indexCount = wire.geometry.index.count
  const update = time => {
    const progress = clamp01((time - 1.4) / 3)
    wire.geometry.setDrawRange(0, Math.floor((indexCount * progress) / 6) * 6)
  }
  return { objects: [wire, lights], reflection, update }
}

/* --------------------------------------------------------------- Estrella */

function createStar() {
  const shape = new Shape()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 0.115 : 0.27
    const angle = Math.PI / 2 + (i * Math.PI) / 5
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2
  }).center()
  const star = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color: '#ffae1f',
      emissive: '#ff8400',
      emissiveIntensity: 0.35,
      metalness: 0.75,
      roughness: 0.26
    })
  )
  star.position.y = TREE_HEIGHT + 0.34

  const glow = new Points(
    new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3)),
    null
  )
  glow.position.copy(star.position)
  return { star, glow }
}

/* ------------------------------------------------------- Fondo, piso, nieve */

function createBackdrop(center) {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { center: { value: center }, aspect: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform vec2 center;
        uniform float aspect;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - center) * vec2(aspect, 1.0));
          vec3 color = mix(vec3(0.0045, 0.074, 0.060), vec3(0.0010, 0.0105, 0.0145), smoothstep(0.0, 0.85, d));
          // Ruido mínimo para que el degradado no se vea en bandas.
          color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0012;
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false
    })
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -3
  return mesh
}

function createFloor(uniforms) {
  const mesh = new Mesh(
    new PlaneGeometry(16, 16),
    new ShaderMaterial({
      uniforms: { clock: uniforms.clock },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float clock;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          vec3 snow = mix(vec3(0.34, 0.46, 0.55), vec3(0.05, 0.14, 0.17), smoothstep(0.8, 4.6, r));
          float shadow = smoothstep(1.9, 0.1, r) * smoothstep(0.2, 1.8, clock);
          snow *= 1.0 - 0.72 * shadow;
          float warm = exp(-pow((r - 1.75) * 1.25, 2.0)) * smoothstep(1.5, 4.0, clock);
          snow += vec3(0.30, 0.155, 0.05) * warm;
          gl_FragColor = vec4(snow, 1.0 - smoothstep(2.2, 6.2, r));
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false
    })
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = -2
  return mesh
}

function createSnow(random, uniforms, count) {
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (random() - 0.5) * 11
    positions[i * 3 + 1] = random() * 7
    positions[i * 3 + 2] = lerp(-4, 4.5, random())
    seeds[i * 2] = random()
    seeds[i * 2 + 1] = random()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new BufferAttribute(seeds, 2))
  const snow = new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 seed;
        uniform float clock;
        uniform float pointScale;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - clock * (0.22 + seed.x * 0.3), 7.0);
          p.x += sin(clock * (0.4 + seed.y * 0.5) + seed.x * 6.2831) * 0.22;
          vAlpha = (0.35 + seed.y * 0.55) * smoothstep(0.0, 0.4, p.y);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = (0.025 + seed.x * 0.035) * pointScale / -view.z;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.85, 0.93, 1.0), smoothstep(1.0, 0.25, d) * vAlpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false
    })
  )
  snow.frustumCulled = false
  return snow
}

/** Cuarto con paneles de luz que solo existe para reflejarse en esferas y estrella. */
function createReflections(renderer) {
  const room = new Scene()
  const sphere = new SphereGeometry(1, 16, 12)
  const addLight = (color, power, position, size) => {
    const mesh = new Mesh(sphere, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }))
    mesh.position.set(...position)
    mesh.scale.setScalar(size)
    room.add(mesh)
  }
  const walls = new Mesh(sphere, new MeshBasicMaterial({ color: '#17443f', side: BackSide }))
  walls.scale.setScalar(12)
  room.add(walls)
  addLight('#ffffff', 14, [-5, 6, 6], 1.5)
  addLight('#ffc27a', 9, [6, 1, 5], 1.2)
  addLight('#a9d8ff', 6, [2, 7, -6], 1.8)
  addLight('#ffb35c', 4, [0, -7, 2], 3)

  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(room, 0.02)
  generator.dispose()
  disposeObjects(room)
  return target
}

function disposeObjects(root) {
  root.traverse(object => {
    object.geometry?.dispose()
    object.material?.dispose()
    if (object.isInstancedMesh) object.dispose()
  })
}

/* ----------------------------------------------------------------- Escena */

/**
 * Dibuja el árbol dentro de `container` y devuelve una función que detiene la
 * animación y libera la memoria de la tarjeta gráfica. En vertical, el árbol ocupa
 * el espacio entre los elementos `above` y `below`.
 */
export function createTreeScene(container, { above, below, onContextLost }) {
  const portrait = window.matchMedia(PORTRAIT_QUERY)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const lowPower = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720
  const random = seededRandom(2412)

  // El canvas se crea aquí y no en React: al liberar el contexto ya no se puede reutilizar.
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  let pixelRatio = Math.min(window.devicePixelRatio, lowPower ? 1.75 : 2)
  const canvas = renderer.domElement
  container.append(canvas)

  const scene = new Scene()
  const environment = createReflections(renderer)
  scene.environment = environment.texture
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40)
  const uniforms = { clock: { value: 0 }, pointScale: { value: 1 } }

  const center = new Vector2(0.5, 0.5)
  const backdrop = createBackdrop(center)
  const tree = new Group()

  const trunk = new Mesh(
    new CylinderGeometry(0.025, 0.12, TREE_HEIGHT, 10).translate(0, TREE_HEIGHT / 2, 0),
    new MeshLambertMaterial({ color: '#4a2d1a' })
  )
  const growing = [...createBranches(random, lowPower), ...createOrnaments(random)]
  const garland = createGarland(random, uniforms)
  const { star, glow } = createStar()
  glow.geometry.setAttribute('tint', new BufferAttribute(new Float32Array([1, 0.62, 0.22]), 3))
  glow.geometry.setAttribute('seed', new BufferAttribute(new Float32Array([0.3, BUILD_TIME - 1]), 2))
  glow.material = new ShaderMaterial({
    vertexShader: LIGHT_VERTEX,
    fragmentShader: LIGHT_FRAGMENT,
    uniforms: { ...uniforms, size: { value: 1.7 }, core: { value: 0 }, intensity: { value: 0.7 } },
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false
  })

  tree.add(trunk, ...growing.map(g => g.mesh), ...garland.objects, garland.reflection, star, glow)

  const moon = new DirectionalLight('#dcefff', 2.6)
  moon.position.set(-3, 6, 5)
  const rim = new DirectionalLight('#6fd0c0', 1.6)
  rim.position.set(4, 3, -5)
  const warmth = new PointLight('#ffa64d', 0, 6, 1.6)
  warmth.position.set(0.6, 1.2, 2.4)

  scene.add(
    backdrop,
    createFloor(uniforms),
    tree,
    createSnow(random, uniforms, lowPower ? 140 : 230),
    new HemisphereLight('#a8d8d2', '#2a1c10', 1.5),
    moon,
    rim,
    warmth
  )

  let built = false
  const draw = time => {
    const angle = time * SPIN_SPEED
    uniforms.clock.value = time
    tree.rotation.y = angle
    star.rotation.y = -angle + 0.22 * Math.sin(time * 1.6)

    if (!built) {
      growing.forEach(piece => piece.update(time))
      garland.update(time)
      trunk.scale.setScalar(Math.max(clamp01((time - 0.3) / 3), 0.0001))
      const s = ease((time - (BUILD_TIME - 1.2)) / 1.1)
      star.visible = s > 0
      star.scale.setScalar(Math.max(s, 0.0001))
      warmth.intensity = 7 * clamp01((time - 1.5) / 3)
      built = time > BUILD_TIME
    }
    renderer.render(scene, camera)
  }

  // Con movimiento reducido se muestra el árbol ya armado y quieto.
  let time = reducedMotion ? BUILD_TIME + 1 : 0
  let frameId = 0

  const resize = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return

    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)

    // Parte de la tarjeta para el árbol (tamaño y desvío del centro): a la derecha en
    // horizontal; en vertical, entre el texto y el botón.
    let area = { w: 0.6, h: 1, x: 0.2, y: 0 }
    if (portrait.matches) {
      const top = (above.offsetTop + above.offsetHeight) / height
      const bottom = below.offsetTop / height
      area = { w: 1, h: bottom - top, x: 0, y: (top + bottom - 1) / 2 }
    }
    const aspect = width / height
    const visibleHeight = Math.max(5.6 / area.h, 3.75 / (aspect * area.w))
    const halfTan = Math.tan((FOV * Math.PI) / 360)
    const distance = visibleHeight / (2 * halfTan)

    camera.aspect = aspect
    camera.position.set(0, 2.08 + distance * 0.13, distance)
    camera.lookAt(0, 2.08, 0)
    camera.setViewOffset(width, height, -area.x * width, -area.y * height, width, height)
    center.set(0.5 + area.x, 0.52 - area.y)
    backdrop.material.uniforms.aspect.value = aspect
    uniforms.pointScale.value = (height * pixelRatio) / (2 * halfTan)

    // Cambiar el tamaño borra el canvas: se redibuja de inmediato para que no parpadee.
    draw(time)
  }

  let previous = 0
  let slowFrames = 0
  const frame = now => {
    frameId = requestAnimationFrame(frame)
    const delta = previous ? (now - previous) / 1000 : 0
    previous = now
    // Tope para que el armado no salte al volver de otra pestaña.
    time += Math.min(delta, 0.05)

    // Equipo lento: baja la resolución en vez de trabarse.
    slowFrames = delta > 0.028 ? slowFrames + 1 : Math.max(slowFrames - 1, 0)
    if (slowFrames > 25 && pixelRatio > 1) {
      pixelRatio = Math.max(pixelRatio * 0.75, 1)
      slowFrames = 0
      resize()
      return
    }
    draw(time)
  }

  const observer = new ResizeObserver(resize)
  const handleContextLost = () => onContextLost()
  canvas.addEventListener('webglcontextlost', handleContextLost)

  resize()
  observer.observe(container)
  // El texto cambia de alto cuando termina de cargar la fuente.
  observer.observe(above)
  if (!reducedMotion) frameId = requestAnimationFrame(frame)

  return () => {
    cancelAnimationFrame(frameId)
    observer.disconnect()
    canvas.removeEventListener('webglcontextlost', handleContextLost)
    disposeObjects(scene)
    environment.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
