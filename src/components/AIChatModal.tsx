import React, { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, MessageCircle, Send, User, X } from 'lucide-react';
import { chatWithAi, type AiChatMessage } from '../services/apiAdapter';
import { Language } from '../i18n/translations';
import { useModalFocus } from '../hooks/useModalFocus';

interface AIChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  language?: Language;
}

export const AIChatModal: React.FC<AIChatModalProps> = ({ isOpen, onClose, theme, language = 'en' }) => {
  const modalRef = useModalFocus<HTMLDivElement>(isOpen, onClose);
  const logRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = language === 'pt'
    ? {
        title: 'Chat CyberKiwi',
        subtitle: 'Converse com o assistente sobre as notícias e riscos de segurança.',
        placeholder: 'Pergunte sobre uma ameaça, CVE ou tendência...',
        send: 'Enviar mensagem',
        sending: 'Analisando...',
        empty: 'Faça uma pergunta sobre inteligência de cibersegurança.',
        error: 'Não foi possível obter uma resposta. Tente novamente.',
      }
    : {
        title: 'CyberKiwi Chat',
        subtitle: 'Ask the assistant about security news and risk context.',
        placeholder: 'Ask about a threat, CVE, or trend...',
        send: 'Send message',
        sending: 'Analyzing...',
        empty: 'Ask a question about cybersecurity intelligence.',
        error: 'Could not get a response. Try again.',
      };

  useEffect(() => {
    if (!isOpen) return;
    setMessages([]);
    setDraft('');
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isSending]);

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || isSending) return;

    const nextMessages: AiChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setDraft('');
    setError(null);
    setIsSending(true);

    try {
      const response = await chatWithAi(nextMessages);
      if (response.success && response.message) {
        setMessages([...nextMessages, { role: 'assistant', content: response.message }]);
      } else {
        setError(response.error || copy.error);
      }
    } catch {
      setError(copy.error);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-chat-modal-title"
        className={`w-full max-w-2xl rounded-hero border shadow-2xl overflow-hidden flex flex-col ${
          theme === 'dark' ? 'bg-neutral-900 border-neutral-700 text-neutral-100' : 'bg-white border-neutral-300 text-neutral-900'
        }`}
      >
        <div className={`p-5 border-b flex items-center justify-between ${theme === 'dark' ? 'bg-neutral-950/80 border-neutral-800' : 'bg-neutral-100 border-neutral-200'}`}>
          <div className="flex items-center gap-3">
            <MessageCircle className="w-5 h-5 text-amber-400" />
            <div>
              <h2 id="ai-chat-modal-title" className="font-display font-bold text-lg">{copy.title}</h2>
              <p className="text-sm text-neutral-400">{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'pt' ? 'Fechar chat' : 'Close chat'}
            className="p-2 rounded-control border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div ref={logRef} role="log" aria-live="polite" aria-relevant="additions" className="min-h-72 max-h-[55vh] overflow-y-auto p-5 space-y-3">
          {messages.length === 0 && (
            <p className="h-56 flex items-center justify-center text-sm text-neutral-500 text-center">{copy.empty}</p>
          )}
          {messages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {message.role === 'assistant' && <Bot className="w-5 h-5 mt-1 text-amber-400 shrink-0" aria-hidden="true" />}
              <div className={`max-w-[85%] rounded-card border px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                message.role === 'user'
                  ? 'bg-amber-500 text-black border-amber-500'
                  : theme === 'dark'
                    ? 'bg-neutral-950 border-neutral-800 text-neutral-200'
                    : 'bg-neutral-100 border-neutral-200 text-neutral-900'
              }`}>
                {message.content}
              </div>
              {message.role === 'user' && <User className="w-5 h-5 mt-1 text-amber-400 shrink-0" aria-hidden="true" />}
            </div>
          ))}
          {isSending && (
            <div className="flex items-center gap-2 text-sm text-neutral-400" role="status">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              <span>{copy.sending}</span>
            </div>
          )}
        </div>

        <form action="/api/ai/chat" method="post" aria-labelledby="ai-chat-modal-title" onSubmit={handleSubmit} className={`p-4 border-t ${theme === 'dark' ? 'border-neutral-800 bg-neutral-950/50' : 'border-neutral-200 bg-neutral-50'}`}>
          <label htmlFor="ai-chat-message" className="sr-only">{copy.placeholder}</label>
          <div className="flex items-end gap-2">
            <textarea
              id="ai-chat-message"
              name="message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              required
              maxLength={4000}
              rows={2}
              enterKeyHint="send"
              placeholder={copy.placeholder}
              aria-describedby={error ? 'ai-chat-error' : undefined}
              className={`flex-1 resize-y min-h-12 rounded-card border px-3 py-2 text-sm font-inherit focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 ${theme === 'dark' ? 'bg-neutral-900 border-neutral-700 text-neutral-100 placeholder-neutral-500' : 'bg-white border-neutral-300 text-neutral-900 placeholder-neutral-500'}`}
            />
            <button type="submit" disabled={isSending || !draft.trim()} aria-label={copy.send} className="min-h-12 min-w-12 rounded-card bg-amber-500 text-black flex items-center justify-center hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed">
              {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
          {error && <p id="ai-chat-error" role="alert" className="mt-2 text-sm font-semibold text-red-400">{error}</p>}
        </form>
      </div>
    </div>
  );
};
