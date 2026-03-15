# VMokh - 3D AI Virtual Person

A web app that renders a rigged 3D character, chats with an LLM, and speaks responses with Google GenAI text-to-speech while driving avatar animation.

## Demo: https://virtual-person.vercel.app

## What This Project Does

- Renders a real-time 3D avatar with React Three Fiber.
- Uses Google GenAI (`gemini-2.0-flash`) for fast conversational text responses.
- Uses Google GenAI TTS (`gemini-2.5-flash-preview-tts`) for spoken output.
- Plays idle animation by default, switches to talking animation while audio is playing.
- Shows chat history in a translucent UI panel with a bottom composer input.

## Tech Stack

- React + Vite
- Three.js + React Three Fiber + Drei
- Google GenAI SDK (`@google/genai`)
- Web Audio API (PCM playback)

## Project Structure

- `src/App.tsx` - typed app orchestration and state flow
- `src/components/` - small UI/scene components (`SceneView`, `VirtualPerson`, `ChatOverlay`, `ModelLoader`)
- `src/lib/assistant.ts` - typed LLM prompt + TTS generation calls
- `src/types/` - shared TypeScript interfaces
- `src/utils/audio.ts` - PCM decoding helper for Web Audio playback
- `public/models/` - character and animation GLB assets
- `.env.example` - required environment variables

## Required Environment Variable

Create `.env.local` (or `.env`) in the project root:

```bash
VITE_GEMINI_API_KEY=your_google_ai_api_key_here
```

## Local Development

```bash
npm install
npm run dev
```

Open the local URL shown by Vite.

## Build

```bash
npm run build
npm run preview
```

## How the Runtime Flow Works

1. User sends a message.
2. App calls Gemini Flash for response text.
3. App calls Gemini Flash TTS for audio data.
4. Only when audio is ready:
   - assistant text appears in chat
   - avatar talking animation starts
   - audio playback starts
5. When playback ends, avatar returns to idle animation.


## Notes

- 3D assets are large; first load may take time.
- Browser autoplay policies may require a user gesture before audio playback.
- TTS and LLM calls run client-side and require a valid API key.
