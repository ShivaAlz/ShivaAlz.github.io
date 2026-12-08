import { Canvas } from '@react-three/fiber'
import { PortraitCloud } from './PortraitCloud'

type Props = {
  reducedMotion: boolean
}

// Decorative, so hidden from screen readers.
export const Scene = ({ reducedMotion }: Props) => {
  const isSmallScreen = window.matchMedia('(max-width: 768px)').matches
  const maxPoints = isSmallScreen ? 10000 : 22000
  const offsetX = isSmallScreen ? 0 : 1.8

  return (
    <div className="scene" aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 7], fov: 45 }}
        dpr={[1, 1.5]}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <PortraitCloud maxPoints={maxPoints} reducedMotion={reducedMotion} offsetX={offsetX} />
      </Canvas>
    </div>
  )
}
