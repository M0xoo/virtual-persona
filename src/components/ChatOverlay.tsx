import type { FormEvent, RefObject } from 'react'
import type { ChatMessage } from '../types/chat'

interface ChatOverlayProps {
  chatHistory: ChatMessage[]
  isThinking: boolean
  message: string
  historyRef: RefObject<HTMLDivElement | null>
  onMessageChange: (value: string) => void
  onSubmit: () => void
}

export function ChatOverlay({
  chatHistory,
  isThinking,
  message,
  historyRef,
  onMessageChange,
  onSubmit,
}: ChatOverlayProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <section className="chat-panel">
      <div className="message-history" ref={historyRef}>
        {chatHistory.length === 0 ? (
          <div className="message empty">Send a message to start chatting.</div>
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
        {isThinking ? <div className="message assistant thinking">Thinking...</div> : null}
      </div>

      <form className="composer" onSubmit={handleSubmit}>
        <input
          id="message"
          type="text"
          value={message}
          onChange={(event) => onMessageChange(event.target.value)}
          placeholder={isThinking ? 'Thinking...' : 'Type a message and press Enter'}
          disabled={isThinking}
        />
      </form>
    </section>
  )
}
