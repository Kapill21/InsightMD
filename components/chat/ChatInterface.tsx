'use client';

import { useChat } from '@ai-sdk/react';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { Stethoscope } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

const SUGGESTION_CHIPS = [
  'I have a severe headache that started suddenly',
  'My throat has been sore for 3 days with fever',
  'Can I take ibuprofen with my blood pressure medication?',
  "I have a rash on my arm — I'll attach a photo",
];

export function ChatInterface() {
  const { messages, sendMessage, status } = useChat();

  const isLoading = status === 'streaming' || status === 'submitted';

  const handleSend = (text: string, files?: FileList) => {
    if (!text && !files) return;
    sendMessage({ text, files });
  };

  const handleSuggestion = (text: string) => {
    sendMessage({ text });
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border px-6 py-3 flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center shrink-0">
          <Stethoscope size={18} className="text-primary-foreground" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold leading-none">Diagnostic Assistant</h1>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            AI-powered symptom triage · Not a substitute for medical care
          </p>
        </div>
      </header>

      {/* Empty state or message list */}
      {messages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center px-6 py-8 overflow-y-auto">
          <div className="max-w-lg w-full space-y-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
              <Stethoscope size={32} className="text-primary" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-semibold">How can I help you today?</h2>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                Describe your symptoms, attach photos, or ask about medications. I&apos;ll help you
                understand what might be happening and what level of care you need.
              </p>
            </div>

            <Separator />

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Try asking about
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTION_CHIPS.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => handleSuggestion(suggestion)}
                    className="p-3 rounded-xl border border-border hover:bg-muted text-left text-sm transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground pt-2">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                Symptom analysis
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />
                ICD code mapping
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 inline-block" />
                Image analysis
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500 inline-block" />
                Drug interactions
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 inline-block" />
                Triage guidance
              </span>
            </div>
          </div>
        </div>
      ) : (
        <MessageList messages={messages} isLoading={isLoading} />
      )}

      {/* Input area */}
      <ChatInput onSend={handleSend} isLoading={isLoading} />
    </div>
  );
}
