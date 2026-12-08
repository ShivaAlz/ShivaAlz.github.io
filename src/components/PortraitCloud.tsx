import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import portraitUrl from '../assets/portrait.jpg'
import phdUrl from '../assets/phd.webp'
import vrvisUrl from '../assets/vrvis.webp'
import imsUrl from '../assets/ims.webp'
import closingUrl from '../assets/closing.webp'
import {
  sampleArtwork,
  samplePortrait,
  scatterPositions,
  type ArtworkData,
  type PointCloudData,
} from '../lib/samplePortrait'
import { sceneState } from '../lib/sceneState'
import shirazUrl from '../assets/shiraz.webp'
import magdeburgUrl from '../assets/magdeburg.webp'
import { FLIGHT, LANDMARK_SHARE, journeyShape } from '../lib/journey'

// Every point stores its position in every shape; the vertex shader blends
// between them, so per frame only a few uniforms change.
const vertexShader = /* glsl */ `
  #define PI 3.14159265
  attribute vec3 aScatter;
  attribute vec3 color;
  attribute vec3 aPhd;
  attribute vec3 aPhdColor;
  attribute vec3 aVrvis;
  attribute vec3 aVrvisColor;
  attribute vec3 aIms;
  attribute vec3 aImsColor;
  attribute vec3 aClosing;
  attribute vec3 aClosingColor;
  attribute vec3 aJourney;
  attribute vec3 aJourneyColor;
  // w = kind: 1 arc (x = progress), 2 landmark (xyz = rise), 3 airplane (xy = shape)
  attribute vec4 aMotion;
  uniform vec3 uFrom; // flight endpoints on the unit sphere
  uniform vec3 uTo;
  uniform float uOmega;
  uniform float uRadius;
  uniform float uLift;
  uniform float uClosing;
  uniform float uGather;
  uniform float uPhd;
  uniform float uVrvis;
  uniform float uIms;
  uniform float uJourney;
  uniform float uTime;
  uniform float uSize;
  varying vec3 vColor;

  // Must match the arc built in journey.ts (slerp + lift).
  vec3 arcPoint(float t) {
    vec3 p = (sin((1.0 - t) * uOmega) * uFrom + sin(t * uOmega) * uTo) / sin(uOmega);
    return p * uRadius * (1.0 + uLift * sin(PI * t));
  }

  void main() {
    float head = fract(uTime * 0.25); // one flight every 4 s

    float kind = aMotion.w;
    vec3 journey = aJourney;
    // Landmarks grow out of the ground in the last quarter of the morph.
    if (abs(kind - 2.0) < 0.5) journey -= aMotion.xyz * (1.0 - smoothstep(0.75, 1.0, uJourney));
    if (abs(kind - 3.0) < 0.5) {
      float t = clamp(head, 0.0, 0.98);
      vec3 p = arcPoint(t);
      vec3 forward = normalize(arcPoint(t + 0.01) - p);
      vec3 sideways = normalize(cross(forward, normalize(p)));
      float size = smoothstep(0.0, 0.06, head) * smoothstep(1.0, 0.94, head); // hides the wrap-around jump
      journey = p + (forward * aMotion.x + sideways * aMotion.y) * size;
    }

    // Points spread out mid-transition: sin(PI * t) peaks at t = 0.5.
    float burst = sin(PI * uGather) + sin(PI * uJourney) + sin(PI * uPhd)
                + sin(PI * uVrvis) + sin(PI * uIms) + sin(PI * uClosing);

    // Chained in page order, so only the active stage has an effect.
    vec3 pos = mix(aScatter, position, uGather);
    pos = mix(pos, journey, uJourney);
    pos = mix(pos, aPhd, uPhd);
    pos = mix(pos, aVrvis, uVrvis);
    pos = mix(pos, aIms, uIms);
    pos = mix(pos, aClosing, uClosing);
    vColor = mix(color, aJourneyColor, uJourney);
    vColor = mix(vColor, aPhdColor, uPhd);
    vColor = mix(vColor, aVrvisColor, uVrvis);
    vColor = mix(vColor, aImsColor, uIms);
    vColor = mix(vColor, aClosingColor, uClosing);

    // aScatter doubles as a random direction.
    pos += aScatter * 0.12 * burst;

    // Trail behind the airplane, only while the globe is visible.
    float pulse = 0.0;
    if (abs(kind - 1.0) < 0.5) {
      float behind = head - aMotion.x;
      float globeVisible = uJourney * (1.0 - uPhd);
      pulse = behind > 0.0 ? exp(-behind * 8.0) * globeVisible : 0.0;
    }
    vColor += pulse * 0.8;
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = uSize * (1.0 + pulse) / -mvPosition.z;
  }
`

const fragmentShader = /* glsl */ `
  uniform float uPhoto;
  varying vec3 vColor;

  void main() {
    // Soft round points.
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    // Dim (not hide) the points while an image is shown on top.
    float alpha = smoothstep(0.5, 0.15, d) * (1.0 - 0.95 * uPhoto);
    gl_FragColor = vec4(vColor, alpha);
  }
`

const { smoothstep } = THREE.MathUtils

const photoOpacity = () =>
  smoothstep(sceneState.gather, 0.95, 1) * (1 - smoothstep(sceneState.journey, 0, 0.06))

// In page order. Each image is shown once its stage completes and fades
// as soon as the next stage starts.
const ILLUSTRATIONS = [
  { stage: 'phd', next: 'vrvis', url: phdUrl, attribute: 'aPhd', uniform: 'uPhd' },
  { stage: 'vrvis', next: 'ims', url: vrvisUrl, attribute: 'aVrvis', uniform: 'uVrvis' },
  { stage: 'ims', next: 'closing', url: imsUrl, attribute: 'aIms', uniform: 'uIms' },
  { stage: 'closing', next: null, url: closingUrl, attribute: 'aClosing', uniform: 'uClosing' },
] as const

type Stage = keyof typeof sceneState
const shownWhileCentred = (stage: Stage, next: Stage | null) =>
  smoothstep(sceneState[stage], 0.95, 1) * (next ? 1 - smoothstep(sceneState[next], 0, 0.06) : 1)

const imageTexture = (canvas: HTMLCanvasElement) => {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

type Shapes = {
  face: PointCloudData
  hafezieh: ArtworkData
  cathedral: ArtworkData
  illustrations: ArtworkData[] // same order as ILLUSTRATIONS
}

type Props = {
  maxPoints: number
  reducedMotion: boolean
  offsetX: number // keeps the shapes clear of the text on wide screens
}

export const PortraitCloud = ({ maxPoints, reducedMotion, offsetX }: Props) => {
  const [shapes, setShapes] = useState<Shapes | null>(null)
  const groupRef = useRef<THREE.Group>(null)
  const materialRef = useRef<THREE.ShaderMaterial>(null)
  const photoRef = useRef<THREE.MeshBasicMaterial>(null)
  const illustrationRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([])

  // Same point count for every image, so point i maps across all shapes.
  useEffect(() => {
    Promise.all([
      samplePortrait(portraitUrl, maxPoints),
      sampleArtwork(shirazUrl, Math.floor(maxPoints * LANDMARK_SHARE)),
      sampleArtwork(magdeburgUrl, Math.floor(maxPoints * LANDMARK_SHARE)),
      Promise.all(ILLUSTRATIONS.map(({ url }) => sampleArtwork(url, maxPoints))),
    ]).then(([face, hafezieh, cathedral, illustrations]) =>
      setShapes({ face, hafezieh, cathedral, illustrations }),
    )
  }, [maxPoints])

  const geometry = useMemo(() => {
    if (!shapes) return null
    const { face, hafezieh, cathedral, illustrations } = shapes
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(face.positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(face.colors, 3))
    geo.setAttribute('aScatter', new THREE.BufferAttribute(scatterPositions(face.count), 3))
    const journey = journeyShape(face.count, hafezieh, cathedral)
    geo.setAttribute('aJourney', new THREE.BufferAttribute(journey.positions, 3))
    geo.setAttribute('aJourneyColor', new THREE.BufferAttribute(journey.colors, 3))
    geo.setAttribute('aMotion', new THREE.BufferAttribute(journey.motion, 4))
    ILLUSTRATIONS.forEach(({ attribute }, k) => {
      geo.setAttribute(attribute, new THREE.BufferAttribute(illustrations[k].positions, 3))
      geo.setAttribute(`${attribute}Color`, new THREE.BufferAttribute(illustrations[k].colors, 3))
    })
    return geo
  }, [shapes])

  const textures = useMemo(
    () =>
      shapes && {
        photo: imageTexture(shapes.face.cutout),
        illustrations: shapes.illustrations.map(({ image }) => imageTexture(image)),
      },
    [shapes],
  )

  const uniforms = useMemo(
    () => ({
      uGather: { value: 0 },
      uJourney: { value: 0 },
      uPhd: { value: 0 },
      uVrvis: { value: 0 },
      uIms: { value: 0 },
      uClosing: { value: 0 },
      uTime: { value: 2 }, // reduced motion: airplane stays mid-flight
      uFrom: { value: new THREE.Vector3(...FLIGHT.from) },
      uTo: { value: new THREE.Vector3(...FLIGHT.to) },
      uOmega: { value: FLIGHT.omega },
      uRadius: { value: FLIGHT.radius },
      uLift: { value: FLIGHT.lift },
      uPhoto: { value: 0 },
      uSize: { value: 30 * Math.min(window.devicePixelRatio, 1.5) },
    }),
    [],
  )

  useFrame(({ clock }) => {
    let imageShown = photoOpacity()
    if (photoRef.current) photoRef.current.opacity = imageShown
    ILLUSTRATIONS.forEach(({ stage, next }, k) => {
      const opacity = shownWhileCentred(stage, next)
      const material = illustrationRefs.current[k]
      if (material) material.opacity = opacity
      imageShown = Math.max(imageShown, opacity)
    })

    // Update via the material: the `uniforms` prop is only read on creation.
    const material = materialRef.current
    if (material) {
      const u = material.uniforms
      u.uPhoto.value = imageShown
      u.uGather.value = sceneState.gather
      u.uJourney.value = sceneState.journey
      ILLUSTRATIONS.forEach(({ stage, uniform }) => {
        u[uniform].value = sceneState[stage]
      })
      if (!reducedMotion) u.uTime.value = clock.elapsedTime
    }

    // Gentle sway only; a full turn would reveal that the shapes are flat.
    if (groupRef.current && !reducedMotion) {
      const formed = Math.max(0, sceneState.gather - 0.8) * 5
      groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.4) * 0.2 * formed
    }
  })

  if (!geometry || !shapes || !textures) return null

  return (
    <group ref={groupRef} position-x={offsetX}>
      <points geometry={geometry}>
        <shaderMaterial
          ref={materialRef}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </points>
      <mesh position-z={0.1}>
        <planeGeometry args={[shapes.face.worldWidth, shapes.face.worldHeight]} />
        <meshBasicMaterial
          ref={photoRef}
          map={textures.photo}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>
      {ILLUSTRATIONS.map(({ stage }, k) => (
        <mesh key={stage} position-z={0.1}>
          <planeGeometry
            args={[shapes.illustrations[k].worldWidth, shapes.illustrations[k].worldHeight]}
          />
          <meshBasicMaterial
            ref={(material) => {
              illustrationRefs.current[k] = material
            }}
            map={textures.illustrations[k]}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}
