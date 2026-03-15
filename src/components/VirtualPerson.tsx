import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { LoopRepeat, type AnimationAction, type AnimationClip, type Group, type Mesh } from 'three'
import type { GLTF } from 'three-stdlib'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { MODEL_FACING_Y, TALK_MODEL_LABELS, TALK_MODEL_PATHS } from '../constants/avatar'

interface VirtualPersonProps {
  speaking: boolean
  talkVariant: number
}

function isReverseClipName(name: string): boolean {
  return /(reverse|backward|backwards|walkback|rewind)/i.test(name)
}

function pickPrimaryClip(animations: AnimationClip[] | undefined): AnimationClip | undefined {
  if (!animations || animations.length === 0) {
    return undefined
  }
  return animations.find((clip) => !isReverseClipName(clip.name)) ?? animations[0]
}

function pickIdleClip(animations: AnimationClip[] | undefined): AnimationClip | undefined {
  if (!animations || animations.length === 0) {
    return undefined
  }
  return (
    animations.find((clip) => /idle|stand|rest|neutral|breath/i.test(clip.name)) ??
    pickPrimaryClip(animations)
  )
}

export function VirtualPerson({ speaking, talkVariant }: VirtualPersonProps) {
  const root = useRef<Group | null>(null)
  const idleSource = useGLTF('/models/idle.glb') as GLTF
  const talkAngry = useGLTF('/models/talk_angry.glb') as GLTF
  const talkPassionate = useGLTF('/models/talk_passionate.glb') as GLTF
  const talkHandsOpen = useGLTF('/models/talk_hands_open.glb') as GLTF
  const talkLeftRaised = useGLTF('/models/talk_left_hand_raised.glb') as GLTF
  const talkLeftHip = useGLTF('/models/talk_left_hand_hip.glb') as GLTF
  const talkRightOpen = useGLTF('/models/talk_right_hand_open.glb') as GLTF

  const scene = useMemo(() => clone(idleSource.scene), [idleSource.scene])

  const { idleClip, talkClips } = useMemo(() => {
    const selectedIdle = pickIdleClip(idleSource.animations)
    const sources = [
      [TALK_MODEL_LABELS[0], talkAngry],
      [TALK_MODEL_LABELS[1], talkPassionate],
      [TALK_MODEL_LABELS[2], talkHandsOpen],
      [TALK_MODEL_LABELS[3], talkLeftRaised],
      [TALK_MODEL_LABELS[4], talkLeftHip],
      [TALK_MODEL_LABELS[5], talkRightOpen],
    ] as const

    const selectedTalks = sources.map(([label, source], index) => {
      const clip = pickPrimaryClip(source.animations)
      if (!clip) {
        return undefined
      }
      const renamed = clip.clone()
      renamed.name = `talk_${index}_${label.replace(/\s+/g, '_').toLowerCase()}`
      return renamed
    })

    return {
      idleClip: selectedIdle ?? selectedTalks.find(Boolean),
      talkClips: selectedTalks,
    }
  }, [idleSource.animations, talkAngry, talkHandsOpen, talkLeftHip, talkLeftRaised, talkPassionate, talkRightOpen])

  const allClips = useMemo(() => {
    const collection: AnimationClip[] = []
    if (idleClip) {
      const idleClone = idleClip.clone()
      idleClone.name = 'idle_primary'
      collection.push(idleClone)
    }
    talkClips.forEach((clip) => {
      if (clip) {
        collection.push(clip)
      }
    })
    return collection
  }, [idleClip, talkClips])

  const { actions } = useAnimations(allClips, root)

  const activeClipName = useMemo(() => {
    const validTalkClips = talkClips.filter(Boolean) as AnimationClip[]
    const talkClip =
      validTalkClips.length > 0 ? validTalkClips[talkVariant % validTalkClips.length] : undefined

    if (speaking && talkClip) {
      return talkClip.name
    }
    if (idleClip) {
      return 'idle_primary'
    }
    return talkClip?.name
  }, [idleClip, speaking, talkClips, talkVariant])

  const activeAction = useMemo<AnimationAction | null | undefined>(
    () => (activeClipName ? actions[activeClipName] : undefined),
    [actions, activeClipName],
  )

  useEffect(() => {
    scene.traverse((item) => {
      const mesh = item as Mesh
      if (!mesh.isMesh) {
        return
      }
      mesh.castShadow = true
      mesh.receiveShadow = true
    })
  }, [scene])

  useEffect(() => {
    if (!actions) {
      return
    }

    Object.values(actions).forEach((action) => action?.stop())

    if (activeAction) {
      activeAction.setLoop(LoopRepeat, Infinity)
      activeAction.clampWhenFinished = false
      activeAction.reset()
      activeAction.setEffectiveTimeScale(speaking ? 1 : 0.9)
      activeAction.fadeIn(0.15).play()
    }

    return () => {
      Object.values(actions).forEach((action) => action?.fadeOut(0.1))
    }
  }, [actions, activeAction, speaking])

  useFrame((state) => {
    if (!root.current) {
      return
    }
    const elapsed = state.clock.getElapsedTime()
    const motionIntensity = speaking ? 1 : 0.35
    root.current.rotation.y = MODEL_FACING_Y + Math.sin(elapsed * 1.15) * 0.05 * motionIntensity
    root.current.rotation.x = Math.sin(elapsed * 0.8) * 0.015 * motionIntensity
    root.current.position.y = -1 + Math.sin(elapsed * (speaking ? 6.5 : 2.2)) * 0.01 * motionIntensity
  })

  return (
    <group ref={root} position={[0, -1, 0]}>
      <primitive object={scene} />
    </group>
  )
}

useGLTF.preload('/models/idle.glb')
TALK_MODEL_PATHS.forEach((path) => useGLTF.preload(path))
