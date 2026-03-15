import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { ModelLoader } from './ModelLoader'
import { VirtualPerson } from './VirtualPerson'

interface SceneViewProps {
  sceneReady: boolean
  loadingProgress: number
  speaking: boolean
  talkVariant: number
}

export function SceneView({ sceneReady, loadingProgress, speaking, talkVariant }: SceneViewProps) {
  return (
    <section className="scene-panel">
      {!sceneReady ? <ModelLoader progress={loadingProgress} /> : null}
      <Canvas camera={{ position: [0, 1.2, 2.7], fov: 34 }} shadows gl={{ antialias: true, alpha: true }}>
        <hemisphereLight intensity={0.75} />
        <directionalLight
          castShadow
          position={[2.8, 4.6, 2.2]}
          intensity={1.6}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <Suspense fallback={null}>
          <VirtualPerson speaking={speaking} talkVariant={talkVariant} />
        </Suspense>
        <ContactShadows position={[0, -1, 0]} opacity={0.45} blur={1.8} />
        <OrbitControls
          enablePan={false}
          maxPolarAngle={Math.PI / 1.9}
          minDistance={1.7}
          maxDistance={3.8}
          target={[0, 0.55, 0]}
        />
      </Canvas>
    </section>
  )
}
