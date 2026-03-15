import { useEffect, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { getAssistantReply, synthesizeSpeechPcm } from './lib/assistant'
import { TALK_MODEL_PATHS } from './constants/avatar'
import { pcm16Base64ToAudioBuffer } from './utils/audio'
import { SceneView } from './components/SceneView'
import { ChatOverlay } from './components/ChatOverlay'
import type { ChatMessage } from './types/chat'
import './App.css'

interface SpeakTextOptions {
  onAudioStart?: () => void
}

function App() {
  const [message, setMessage] = useState<string>('')
  const [visualTalking, setVisualTalking] = useState<boolean>(false)
  const [talkVariant, setTalkVariant] = useState<number>(0)
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  const [isThinking, setIsThinking] = useState<boolean>(false)
  const [sceneReady, setSceneReady] = useState<boolean>(false)

  const visualResetTimeoutRef = useRef<number | undefined>(undefined)
  const historyRef = useRef<HTMLDivElement | null>(null)
  const audioContextRef = useRef<AudioContext | undefined>(undefined)
  const audioSourceRef = useRef<AudioBufferSourceNode | undefined>(undefined)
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
    const timeout = window.setTimeout(() => setSceneReady(true), 120)
    return () => window.clearTimeout(timeout)
  }, [assetsLoading])

  const stopCurrentAudio = (): void => {
    if (!audioSourceRef.current) {
      return
    }
    audioSourceRef.current.onended = null
    audioSourceRef.current.stop()
    audioSourceRef.current.disconnect()
    audioSourceRef.current = undefined
  }

  const speakText = async (text: string, { onAudioStart }: SpeakTextOptions = {}): Promise<void> => {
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
      const audioBuffer = pcm16Base64ToAudioBuffer(audioContext, ttsResult.base64Audio, ttsResult.sampleRate)
      const source = audioContext.createBufferSource()
      source.buffer = audioBuffer
      source.connect(audioContext.destination)
      source.onended = () => {
        setVisualTalking(false)
        if (audioSourceRef.current === source) {
          audioSourceRef.current = undefined
        }
      }

      audioSourceRef.current = source
      onAudioStart?.()
      setVisualTalking(true)
      source.start(0)
    } catch {
      onAudioStart?.()
      const timeout = Math.max(1400, text.length * 45)
      visualResetTimeoutRef.current = window.setTimeout(() => {
        setVisualTalking(false)
      }, timeout)
    }
  }

  const onTalk = async (): Promise<void> => {
    const userMessage = message.trim()
    if (!userMessage || isThinking) {
      return
    }

    setIsThinking(true)
    setMessage('')

    const nextHistory = [...chatHistory, { role: 'user' as const, text: userMessage }]
    setChatHistory(nextHistory.slice(-20))

    let reply = ''
    try {
      reply = await getAssistantReply({
        userMessage,
        history: nextHistory,
      })
    } catch {
      reply = 'I could not reach the model right now. Check VITE_GEMINI_API_KEY and try again.'
    }

    const nextVariant = (talkVariant + 1) % TALK_MODEL_PATHS.length
    setTalkVariant(nextVariant)

    await speakText(reply, {
      onAudioStart: () => {
        setChatHistory((previous) => [...previous, { role: 'assistant' as const, text: reply }].slice(-20))
        setIsThinking(false)
      },
    })
  }

  return (
    <div className="app">
      <SceneView
        sceneReady={sceneReady}
        loadingProgress={progress}
        speaking={visualTalking}
        talkVariant={talkVariant}
      />
      <ChatOverlay
        chatHistory={chatHistory}
        isThinking={isThinking}
        message={message}
        historyRef={historyRef}
        onMessageChange={setMessage}
        onSubmit={onTalk}
      />
    </div>
  )
}

export default App
