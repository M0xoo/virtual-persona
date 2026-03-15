import { GoogleGenAI } from '@google/genai'

export const FAST_MODEL_ID = 'gemini-2.0-flash'
export const FAST_TTS_MODEL_ID = 'gemini-2.5-flash-preview-tts'

function formatHistory(history) {
  if (!history || history.length === 0) {
    return 'No prior messages.'
  }

  return history
    .slice(-8)
    .map((entry) => `${entry.role === 'assistant' ? 'Assistant' : 'User'}: ${entry.text}`)
    .join('\n')
}

export async function getAssistantReply({ userMessage, history }) {
  const ai = new GoogleGenAI({ apiKey: getApiKey() })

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

  const text = response.text?.trim()
  if (!text) {
    return 'I am here. Ask me another question.'
  }
  return text
}

function getApiKey() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY.')
  }
  return apiKey
}

function extractAudioPart(response) {
  const candidates = response?.candidates || []
  for (const candidate of candidates) {
    const parts = candidate?.content?.parts || []
    for (const part of parts) {
      const payload = part?.inlineData || part?.inline_data
      if (payload?.data) {
        return payload
      }
    }
  }
  return undefined
}

export async function synthesizeSpeechPcm({ text }) {
  const ai = new GoogleGenAI({ apiKey: getApiKey() })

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

  const audioPart = extractAudioPart(response)
  if (!audioPart?.data) {
    throw new Error('No audio data returned from TTS model.')
  }

  return {
    base64Audio: audioPart.data,
    mimeType: audioPart.mimeType || 'audio/L16;rate=24000',
    sampleRate: 24000,
  }
}
