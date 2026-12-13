import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { DemDetail, SpatialMapResult } from '../types'
import { type ColorScaleId, terrainElevationToRGB, valueToRGB } from '../lib/colors'

export interface StationOverlay3D {
  id: number
  code: string
  name: string
  latitude: number
  longitude: number
  elevation_msnm: number
  u: number
  v: number
  in_bounds: boolean
  value?: number
  color?: string
}

export interface Terrain3DHandle {
  capturePNG: () => string | null
  resetCamera: () => void
}

interface Terrain3DCanvasProps {
  dem: DemDetail
  stations: StationOverlay3D[]
  spatialOverlay?: SpatialMapResult | null
  overlayMode: 'terrain' | 'pollution' | 'hybrid'
  colorScale?: ColorScaleId
  exaggeration?: number
  showWireframe?: boolean
  showStations?: boolean
  showGradient?: boolean
  heightClass?: string
}

function makeTextSprite(text: string, bgColor = '#0F2942'): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 84
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = bgColor
  ctx.beginPath()
  ctx.roundRect(8, 10, 344, 64, 16)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 28px "IBM Plex Mono", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 180, 43)

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(2.55, 0.62, 1)
  return sprite
}

export const Terrain3DCanvas = forwardRef<Terrain3DHandle, Terrain3DCanvasProps>(
  function Terrain3DCanvas(
    {
      dem,
      stations,
      spatialOverlay,
      overlayMode,
      colorScale = 'ica',
      exaggeration = 2.4,
      showWireframe = false,
      showStations = true,
      showGradient = false,
      heightClass = 'h-[540px]',
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null)
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
    const controlsRef = useRef<OrbitControls | null>(null)

    useImperativeHandle(ref, () => ({
      capturePNG: () => {
        if (!rendererRef.current) return null
        return rendererRef.current.domElement.toDataURL('image/png')
      },
      resetCamera: () => {
        if (cameraRef.current && controlsRef.current) {
          cameraRef.current.position.set(14.5, 11.5, 15.5)
          controlsRef.current.target.set(0, 1.2, 0)
          controlsRef.current.update()
        }
      },
    }))

    useEffect(() => {
      const container = mountRef.current
      if (!container || !dem?.elevation_grid?.length) return

      const width = container.clientWidth || 800
      const height = container.clientHeight || 520

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x0b1626)
      scene.fog = new THREE.FogExp2(0x0b1626, 0.014)

      const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200)
      camera.position.set(14.5, 11.5, 15.5)
      cameraRef.current = camera

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(width, height)
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      container.innerHTML = ''
      container.appendChild(renderer.domElement)
      rendererRef.current = renderer

      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.dampingFactor = 0.06
      controls.minDistance = 6
      controls.maxDistance = 42
      controls.maxPolarAngle = Math.PI * 0.48
      controls.target.set(0, 1.2, 0)
      controls.update()
      controlsRef.current = controls

      // Iluminación científica de relieve
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85)
      scene.add(hemi)
      const dir1 = new THREE.DirectionalLight(0xffffff, 1.45)
      dir1.position.set(18, 26, 14)
      scene.add(dir1)
      const dir2 = new THREE.DirectionalLight(0x38bdf8, 0.45)
      dir2.position.set(-16, 12, -14)
      scene.add(dir2)

      // Base topográfica (plano de referencia)
      const gridHelper = new THREE.GridHelper(22, 22, 0x1e3a5f, 0x152842)
      gridHelper.position.y = -0.05
      scene.add(gridHelper)

      // Construir malla DEM BufferGeometry (RF-02.3, RF-02.4, RF-06.8)
      const rows = dem.elevation_grid.length
      const cols = dem.elevation_grid[0].length
      const worldSize = 18
      const minE = dem.min_elevation
      const maxE = Math.max(dem.max_elevation, minE + 1)
      const elevSpan = maxE - minE
      const maxHeight3D = 1.4 * exaggeration

      // Preparar muestreo de superficie contaminante si está activa
      const polGrid = spatialOverlay?.estimated_grid
      let polMin = 0
      let polMax = 100
      if (polGrid && polGrid.length > 0) {
        polMin = spatialOverlay!.estimated_stats.min
        polMax = Math.max(spatialOverlay!.estimated_stats.max, polMin + 1e-4)
      }

      const samplePollution = (u: number, v: number): number | null => {
        if (!polGrid || !polGrid.length) return null
        const pr = polGrid.length
        const pc = polGrid[0].length
        const fx = Math.max(0, Math.min(pc - 1, u * (pc - 1)))
        const fy = Math.max(0, Math.min(pr - 1, v * (pr - 1)))
        const x0 = Math.floor(fx)
        const y0 = Math.floor(fy)
        const x1 = Math.min(pc - 1, x0 + 1)
        const y1 = Math.min(pr - 1, y0 + 1)
        const tx = fx - x0
        const ty = fy - y0
        return (
          polGrid[y0][x0] * (1 - tx) * (1 - ty) +
          polGrid[y0][x1] * tx * (1 - ty) +
          polGrid[y1][x0] * (1 - tx) * ty +
          polGrid[y1][x1] * tx * ty
        )
      }

      const positions = new Float32Array(rows * cols * 3)
      const colors = new Float32Array(rows * cols * 3)
      const indices: number[] = []

      for (let r = 0; r < rows; r++) {
        const v = r / Math.max(rows - 1, 1) // 0 = Norte (-Z), 1 = Sur (+Z)
        for (let c = 0; c < cols; c++) {
          const u = c / Math.max(cols - 1, 1) // 0 = Oeste (-X), 1 = Este (+X)
          const idx = r * cols + c
          const elev = dem.elevation_grid[r][c]
          const normH = (elev - minE) / elevSpan
          const wx = (u - 0.5) * worldSize
          const wz = (v - 0.5) * worldSize
          const wy = 0.25 + normH * maxHeight3D

          positions[idx * 3] = wx
          positions[idx * 3 + 1] = wy
          positions[idx * 3 + 2] = wz

          const [tr, tg, tb] = terrainElevationToRGB(elev, minE, maxE)
          let fr = tr
          let fg = tg
          let fb = tb

          if (overlayMode !== 'terrain' && spatialOverlay) {
            const pVal = samplePollution(u, v)
            if (pVal !== null) {
              const [pr, pg, pb] = valueToRGB(
                pVal,
                spatialOverlay.threshold,
                colorScale,
                polMin,
                polMax
              )
              if (overlayMode === 'pollution') {
                fr = pr
                fg = pg
                fb = pb
              } else {
                // Híbrido: mezcla relieve topográfico + campo de contaminación
                fr = Math.round(tr * 0.35 + pr * 0.65)
                fg = Math.round(tg * 0.35 + pg * 0.65)
                fb = Math.round(tb * 0.35 + pb * 0.65)
              }
            }
          }

          colors[idx * 3] = fr / 255
          colors[idx * 3 + 1] = fg / 255
          colors[idx * 3 + 2] = fb / 255
        }
      }

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c
          const b = a + 1
          const d = (r + 1) * cols + c
          const e = d + 1
          indices.push(a, d, b, b, d, e)
        }
      }

      const terrainGeo = new THREE.BufferGeometry()
      terrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      terrainGeo.setIndex(indices)
      terrainGeo.computeVertexNormals()

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
      const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
      scene.add(terrainMesh)

      if (showWireframe) {
        const wireMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          wireframe: true,
          transparent: true,
          opacity: 0.14,
        })
        scene.add(new THREE.Mesh(terrainGeo, wireMat))
      }

      // Función auxiliar para altura Y exacta sobre la malla 3D
      const getTerrainY = (u: number, v: number) => {
        const rr = Math.max(0, Math.min(rows - 1, Math.round(v * (rows - 1))))
        const cc = Math.max(0, Math.min(cols - 1, Math.round(u * (cols - 1))))
        const elev = dem.elevation_grid[rr][cc]
        return 0.25 + ((elev - minE) / elevSpan) * maxHeight3D
      }

      // Superponer estaciones de monitoreo sobre el modelo 3D (RF-02.6)
      if (showStations && stations.length > 0) {
        const poleGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.4, 12)
        const headGeo = new THREE.SphereGeometry(0.22, 18, 18)

        stations
          .filter((s) => s.in_bounds)
          .forEach((st) => {
            const wx = (st.u - 0.5) * worldSize
            const wz = (st.v - 0.5) * worldSize
            const wy = getTerrainY(st.u, st.v)

            const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5 })
            const pole = new THREE.Mesh(poleGeo, poleMat)
            pole.position.set(wx, wy + 0.7, wz)
            scene.add(pole)

            const headColor = st.color ? new THREE.Color(st.color) : new THREE.Color(0x06b6d4)
            const headMat = new THREE.MeshStandardMaterial({
              color: headColor,
              emissive: headColor,
              emissiveIntensity: 0.35,
              roughness: 0.25,
            })
            const head = new THREE.Mesh(headGeo, headMat)
            head.position.set(wx, wy + 1.48, wz)
            scene.add(head)

            const labelText =
              st.value !== undefined ? `${st.code}: ${st.value}` : `${st.code} (${st.elevation_msnm}m)`
            const sprite = makeTextSprite(labelText, st.color || '#0F2942')
            sprite.position.set(wx, wy + 2.15, wz)
            scene.add(sprite)
          })
      }

      // Flechas de gradiente ∇C(x,y) flotando sobre el relieve 3D
      if (showGradient && spatialOverlay && spatialOverlay.gradient_vectors.length > 0) {
        const b = spatialOverlay.bounds
        const maxMag = Math.max(...spatialOverlay.gradient_vectors.map((g) => g.magnitude), 1e-4)
        spatialOverlay.gradient_vectors.forEach((vec) => {
          if (vec.magnitude < maxMag * 0.12) return
          const u = (vec.lon - b.min_lon) / Math.max(b.max_lon - b.min_lon, 1e-6)
          const v = (b.max_lat - vec.lat) / Math.max(b.max_lat - b.min_lat, 1e-6)
          if (u < 0 || u > 1 || v < 0 || v > 1) return
          const wx = (u - 0.5) * worldSize
          const wz = (v - 0.5) * worldSize
          const wy = getTerrainY(u, v) + 0.45
          // dx va hacia +X (este), dy va hacia -Z (norte)
          const dir = new THREE.Vector3(vec.dx, 0, -vec.dy).normalize()
          const len = 0.5 + (vec.magnitude / maxMag) * 1.1
          const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(wx, wy, wz), len, 0xfacc15, 0.3, 0.18)
          scene.add(arrow)
        })
      }

      let rafId = 0
      const animate = () => {
        rafId = requestAnimationFrame(animate)
        controls.update()
        renderer.render(scene, camera)
      }
      animate()

      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const nw = Math.max(200, entry.contentRect.width)
          const nh = Math.max(200, entry.contentRect.height)
          camera.aspect = nw / nh
          camera.updateProjectionMatrix()
          renderer.setSize(nw, nh)
        }
      })
      ro.observe(container)

      return () => {
        cancelAnimationFrame(rafId)
        ro.disconnect()
        controls.dispose()
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose()
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
            else obj.material?.dispose()
          }
          if (obj instanceof THREE.Sprite) {
            obj.material.map?.dispose()
            obj.material.dispose()
          }
        })
        renderer.dispose()
      }
    }, [
      dem,
      stations,
      spatialOverlay,
      overlayMode,
      colorScale,
      exaggeration,
      showWireframe,
      showStations,
      showGradient,
    ])

    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0B1626] ${heightClass}`}
      >
        <div ref={mountRef} className="h-full w-full" />
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-slate-950/75 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur">
          Arrastra para rotar · Rueda para zoom · Clic derecho para desplazar
        </div>
      </div>
    )
  }
)
