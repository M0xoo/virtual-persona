import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, OrbitControls, useAnimations, useGLTF, useProgress } from '@react-three/drei'
import { LoopRepeat } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getAssistantReply, synthesizeSpeechPcm } from './lib/assistant'
import './App.css'

function isReverseClipName(name) {
  return /(reverse|backward|backwards|walkback|rewind)/i.test(name)
}

const TALK_MODEL_PATHS = [
  '/models/talk_angry.glb',
  '/models/talk_passionate.glb',
  '/models/talk_hands_open.glb',
  '/models/talk_left_hand_raised.glb',
  '/models/talk_left_hand_hip.glb',
  '/models/talk_right_hand_open.glb',
]

const TALK_MODEL_LABELS = [
  'Angry',
  'Passionate',
  'Hands Open',
  'Left Hand Raised',
  'Left Hand On Hip',
  'Right Hand Open',
]
const MODEL_FACING_Y = 0

function pickPrimaryClip(animations) {
  if (!animations || animations.length === 0) {
    return undefined
  }
  return animations.find((clip) => !isReverseClipName(clip.name)) || animations[0]
}

function pickIdleClip(animations) {
  if (!animations || animations.length === 0) {
    return undefined
  }
  return (
    animations.find((clip) => /idle|stand|rest|neutral|breath/i.test(clip.name)) ||
    pickPrimaryClip(animations)
  )
}

function VirtualPerson({ speaking, talkVariant }) {
  const root = useRef()
  const idleSource = useGLTF('/models/idle.glb')
  const talkAngry = useGLTF('/models/talk_angry.glb')
  const talkPassionate = useGLTF('/models/talk_passionate.glb')
  const talkHandsOpen = useGLTF('/models/talk_hands_open.glb')
  const talkLeftRaised = useGLTF('/models/talk_left_hand_raised.glb')
  const talkLeftHip = useGLTF('/models/talk_left_hand_hip.glb')
  const talkRightOpen = useGLTF('/models/talk_right_hand_open.glb')

  // The rendered mesh is always cloned from idle.glb (fixed model).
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
    ]

    const selectedTalks = sources.map(([label, source], index) => {
      const clip = pickPrimaryClip(source.animations)
      if (!clip) {
        return undefined
      }
      const renamed = clip.clone()
      renamed.name = `talk_${index}_${label.replaceAll(' ', '_').toLowerCase()}`
      return renamed
    })

    const fallbackIdle = selectedTalks.find(Boolean)
    return {
      idleClip: selectedIdle || fallbackIdle,
      talkClips: selectedTalks,
    }
  }, [
    idleSource.animations,
    talkAngry,
    talkHandsOpen,
    talkLeftHip,
    talkLeftRaised,
    talkPassionate,
    talkRightOpen,
  ])

  const allClips = useMemo(() => {
    const collection = []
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
    const hasTalkClips = talkClips.length > 0
    const talkClip = hasTalkClips ? talkClips[talkVariant % talkClips.length] : undefined
    if (speaking && talkClip) {
      return talkClip.name
    }
    return idleClip ? 'idle_primary' : talkClip?.name
  }, [idleClip, speaking, talkClips, talkVariant])

  const activeAction = useMemo(
    () => (activeClipName ? actions[activeClipName] : undefined),
    [actions, activeClipName],
  )

  useEffect(() => {
    scene.traverse((item) => {
      if (!item.isMesh) {
        return
      }
      item.castShadow = true
      item.receiveShadow = true
    })
  }, [scene])

  useEffect(() => {
    if (!actions) {
      return
    }

    Object.values(actions).forEach((action) => {
      action?.stop()
    })

    if (activeAction) {
      activeAction.setLoop(LoopRepeat, Infinity)
      activeAction.clampWhenFinished = false
      activeAction.reset()
      activeAction.setEffectiveTimeScale(speaking ? 1 : 0.9)
      activeAction.fadeIn(0.15).play()
    }

    return () => {
      Object.values(actions).forEach((action) => {
        action?.fadeOut(0.1)
      })
    }
  }, [actions, activeAction, speaking])

  useFrame((state) => {
    if (!root.current) {
      return
    }
    const elapsed = state.clock.getElapsedTime()
    // Keep subtle movement even without clip data, stronger while speaking.
    const motionIntensity = speaking ? 1 : 0.35
    root.current.rotation.y = MODEL_FACING_Y + Math.sin(elapsed * 1.15) * 0.05 * motionIntensity
    root.current.rotation.x = Math.sin(elapsed * 0.8) * 0.015 * motionIntensity
    root.current.position.y =
      -1 + Math.sin(elapsed * (speaking ? 6.5 : 2.2)) * 0.01 * motionIntensity
  })

  return (
    <group ref={root} position={[0, -1, 0]}>
      <primitive object={scene} />
    </group>
  )
}

function pcm16Base64ToAudioBuffer(audioContext, base64Audio, sampleRate) {
  const binaryString = atob(base64Audio)
  const sampleCount = Math.floor(binaryString.length / 2)
  const channelData = new Float32Array(sampleCount)

  for (let i = 0; i < sampleCount; i += 1) {
    const lo = binaryString.charCodeAt(i * 2)
    const hi = binaryString.charCodeAt(i * 2 + 1)
    let value = (hi << 8) | lo
    if (value >= 0x8000) {
      value -= 0x10000
    }
    channelData[i] = value / 0x8000
  }

  const buffer = audioContext.createBuffer(1, sampleCount, sampleRate)
  buffer.getChannelData(0).set(channelData)
  return buffer
}

function App() {
  const [message, setMessage] = useState('')
  const [speaking, setSpeaking] = useState(false)
  const [visualTalking, setVisualTalking] = useState(false)
  const [talkVariant, setTalkVariant] = useState(0)
  const [chatHistory, setChatHistory] = useState([])
  const [isThinking, setIsThinking] = useState(false)
  const visualResetTimeoutRef = useRef(undefined)
  const historyRef = useRef(undefined)
  const audioContextRef = useRef(undefined)
  const audioSourceRef = useRef(undefined)
  const [sceneReady, setSceneReady] = useState(false)
  const { active: assetsLoading, progress } = useProgress()

  useEffect(() => {
    return () => {
      if (visualResetTimeoutRef.current) {
        window.clearTimeout(visualResetTimeoutRef.current)
      }
      if (audioSourceRef.current) {
        audioSourceRef.current.onended = null
        audioSourceRef.current.stop()
        audioSourceRef.current.disconnect()
        audioSourceRef.current = undefined
      }
    }
  }, [])

  useEffect(() => {
    if (!historyRef.current) {
      return
    }
    historyRef.current.scrollTop = historyRef.current.scrollHeight
  }, [chatHistory, isThinking])

  useEffect(() => {
    if (assetsLoading) {
      setSceneReady(false)
      return
    }

    const timeout = window.setTimeout(() => {
      setSceneReady(true)
    }, 120)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [assetsLoading])

  const stopCurrentAudio = () => {
    if (!audioSourceRef.current) {
      return
    }
    audioSourceRef.current.onended = null
    audioSourceRef.current.stop()
    audioSourceRef.current.disconnect()
    audioSourceRef.current = undefined
  }

  const speakText = async (text, { onAudioStart } = {}) => {
    setSpeaking(false)
    setVisualTalking(false)
    if (visualResetTimeoutRef.current) {
      window.clearTimeout(visualResetTimeoutRef.current)
      visualResetTimeoutRef.current = undefined
    }

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new window.AudioContext()
      }
      const audioContext = audioContextRef.current
      await audioContext.resume()

      stopCurrentAudio()
      const ttsResult = await synthesizeSpeechPcm({ text })
      const audioBuffer = pcm16Base64ToAudioBuffer(
        audioContext,
        ttsResult.base64Audio,
        ttsResult.sampleRate,
      )

      const source = audioContext.createBufferSource()
      source.buffer = audioBuffer
      source.connect(audioContext.destination)
      source.onended = () => {
        setSpeaking(false)
        setVisualTalking(false)
        if (audioSourceRef.current === source) {
          audioSourceRef.current = undefined
        }
      }

      audioSourceRef.current = source
      // Start avatar animation only when audio is ready to play.
      onAudioStart?.()
      setSpeaking(true)
      setVisualTalking(true)
      source.start(0)
    } catch (error) {
      onAudioStart?.()
      const timeout = Math.max(1400, text.length * 45)
      visualResetTimeoutRef.current = window.setTimeout(() => {
        setSpeaking(false)
        setVisualTalking(false)
      }, timeout)
    }
  }

  const onTalk = async () => {
    const userMessage = message.trim()
    if (!userMessage || isThinking) {
      return
    }

    setIsThinking(true)
    setMessage('')
    const nextHistory = [...chatHistory, { role: 'user', text: userMessage }]
    setChatHistory(nextHistory.slice(-20))

    let reply = ''
    try {
      reply = await getAssistantReply({
        userMessage,
        history: nextHistory,
      })
    } catch (error) {
      reply = 'I could not reach the model right now. Check VITE_GEMINI_API_KEY and try again.'
    }

    const nextVariant = (talkVariant + 1) % TALK_MODEL_PATHS.length
    setTalkVariant(nextVariant)
    speakText(reply, {
      onAudioStart: () => {
        setChatHistory((previous) => [...previous, { role: 'assistant', text: reply }].slice(-20))
        setIsThinking(false)
      },
    })
  }

  return (
    <div className="app">
      <section className="scene-panel">
        {!sceneReady ? (
          <div className="model-loader" aria-live="polite" role="status">
            <div className="spinner" />
            <p>Loading model... {Math.round(progress)}%</p>
          </div>
        ) : null}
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
            <VirtualPerson speaking={visualTalking} talkVariant={talkVariant} />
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

      <section className="chat-panel">
        <div className="message-history" ref={historyRef}>
          {chatHistory.length === 0 ? (
            <div className="message empty">
              Send a message to start chatting.
            </div>
          ) : (
            chatHistory.map((entry, index) => (
              <div
                key={`${entry.role}-${index}`}
                className={`message ${entry.role === 'assistant' ? 'assistant' : 'user'}`}
              >
                {entry.text}
              </div>
            ))
          )}
          {isThinking ? (
            <div className="message assistant thinking">
              Thinking...
            </div>
          ) : null}
        </div>

        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault()
            onTalk()
          }}
        >
          <input
            id="message"
            type="text"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={isThinking ? 'Thinking...' : 'Type a message and press Enter'}
            disabled={isThinking}
          />
        </form>
      </section>
    </div>
  )
}

useGLTF.preload('/models/idle.glb')
useGLTF.preload('/models/talk_angry.glb')
useGLTF.preload('/models/talk_passionate.glb')
useGLTF.preload('/models/talk_hands_open.glb')
useGLTF.preload('/models/talk_left_hand_raised.glb')
useGLTF.preload('/models/talk_left_hand_hip.glb')
useGLTF.preload('/models/talk_right_hand_open.glb')

export default App
