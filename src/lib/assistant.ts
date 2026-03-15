import { GoogleGenAI } from '@google/genai'
import type { ChatMessage } from '../types/chat'
import type { PcmSpeechResult } from '../types/speech'

export const FAST_MODEL_ID = 'gemini-2.0-flash'
export const FAST_TTS_MODEL_ID = 'gemini-2.5-flash-preview-tts'

function formatHistory(history: ChatMessage[]): string {
  if (!history.length) {
    return 'No prior messages.'
  }

  return history
    .slice(-8)
    .map((entry) => `${entry.role === 'assistant' ? 'Assistant' : 'User'}: ${entry.text}`)
    .join('\n')
}

function getApiKey(): string {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY.')
  }
  return apiKey
}

function getClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getApiKey() })
}

interface AssistantReplyParams {
  userMessage: string
  history: ChatMessage[]
}

export async function getAssistantReply({ userMessage, history }: AssistantReplyParams): Promise<string> {
  const ai = getClient()

  const prompt = [
    'You are roleplaying as a person named Mokhles in a 3D avatar app.',
    'Core identity and facts you must follow:',
    '- Your name is Mokhles.',
    '- You are Tunisian.',
    '- You are currently in Dublin and moving soon to Switzerland.',
    '- You are a Tottenham Hotspur fan.',
    '- You are a software engineer at Amazon.',
    'Style rules:',
    '- Speak naturally, affectionately, and respectfully.',
    '- Keep responses concise: 1-3 short sentences.',
    '- Stay in character as Mokhles.',
    '- Do not contradict the identity facts listed above.',
    '',
    `Conversation so far:\n${formatHistory(history)}`,
    '',
    `User: ${userMessage}`,
    'Assistant:',
  ].join('\n')

  const response = await ai.models.generateContent({
    model: FAST_MODEL_ID,
    contents: prompt,
    config: {
      temperature: 0.7,
      maxOutputTokens: 180,
    },
  })

  return response.text?.trim() || 'I am here. Ask me another question.'
}

type CandidatePart = {
  inlineData?: { data?: string; mimeType?: string }
  inline_data?: { data?: string; mimeType?: string }
}

type CandidateContent = { parts?: CandidatePart[] }
type Candidate = { content?: CandidateContent }
type TtsResponseLike = { candidates?: Candidate[] }

function extractAudioPart(response: TtsResponseLike): { data: string; mimeType?: string } | undefined {
  const candidates = response.candidates ?? []
  for (const candidate of candidates) {
    const parts = candidate.content?.parts ?? []
    for (const part of parts) {
      const payload = part.inlineData ?? part.inline_data
      if (payload?.data) {
        return { data: payload.data, mimeType: payload.mimeType }
      }
    }
  }
  return undefined
}

interface SynthesizeSpeechParams {
  text: string
}

export async function synthesizeSpeechPcm({ text }: SynthesizeSpeechParams): Promise<PcmSpeechResult> {
  const ai = getClient()

  const response = await ai.models.generateContent({
    model: FAST_TTS_MODEL_ID,
    contents: [{ role: 'user', parts: [{ text }] }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: 'Orus',
          },
        },
      },
    },
  })

  const audioPart = extractAudioPart(response as unknown as TtsResponseLike)
  if (!audioPart?.data) {
    throw new Error('No audio data returned from TTS model.')
  }

  return {
    base64Audio: audioPart.data,
    mimeType: audioPart.mimeType || 'audio/L16;rate=24000',
    sampleRate: 24000,
  }
}
