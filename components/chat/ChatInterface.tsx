'use client';

import { useChat } from '@ai-sdk/react';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { Activity, ChevronRight, FlaskConical, Pill, ShieldCheck, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const SUGGESTIONS = [
  {
    icon: Activity,
    label: 'Symptom onset',
    text: 'I have a severe headache that started suddenly about 2 hours ago',
  },
  {
    icon: FlaskConical,
    label: 'Drug interaction',
    text: 'Can I take ibuprofen with lisinopril and metformin?',
  },
  {
    icon: Stethoscope,
    label: 'Ongoing illness',
    text: 'My throat has been sore for 3 days with a fever of 101°F',
  },
  {
    icon: ShieldCheck,
    label: 'Image analysis',
    text: "I have a rash on my forearm — I'll attach a photo",
  },
];

export function ChatInterface() {
  const { messages, sendMessage, status } = useChat();
  const isLoading = status === 'streaming' || status === 'submitted';

  const handleSend = (text: string, files?: FileList) => {
    if (!text && !files) return;
    sendMessage({ text, files });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* ── Left Sidebar ─────────────────────────────────────────── */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-sidebar-border">
          <div className="w-8 h-8 rounded-md bg-sidebar-primary/20 flex items-center justify-center">
            <Stethoscope size={16} className="text-sidebar-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">InsightMD</p>
            <p className="text-[10px] text-sidebar-foreground/50 leading-none mt-0.5">Clinical Assistant</p>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {[
            { icon: Activity, label: 'Symptom Triage', active: true },
            { icon: Pill, label: 'Drug Interactions' },
            { icon: FlaskConical, label: 'Lab Interpretation' },
          ].map(({ icon: Icon, label, active }) => (
            <button
              key={label}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${
                active
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                  : 'text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>

        {/* Footer disclaimer */}
        <div className="px-4 py-3 border-t border-sidebar-border">
          <p className="text-[10px] text-sidebar-foreground/40 leading-relaxed">
            For clinical decision support only. Not a substitute for physician judgment.
          </p>
        </div>
      </aside>

      {/* ── Main Panel ───────────────────────────────────────────── */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-3 bg-card border-b border-border shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            {/* Mobile brand */}
            <div className="flex lg:hidden items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center">
                <Stethoscope size={14} className="text-primary" />
              </div>
              <span className="text-sm font-semibold">InsightMD</span>
            </div>

            {/* Breadcrumb on desktop */}
            <div className="hidden lg:flex items-center gap-1.5 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Symptom Triage</span>
              <ChevronRight size={14} />
              <span>New Consultation</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] border-green-300 text-green-700 bg-green-50 gap-1 px-2 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
              Gemini 2.0 Flash
            </Badge>
            <Badge variant="outline" className="text-[10px] border-blue-300 text-blue-700 bg-blue-50 gap-1 px-2 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />
              Voice Dictation
            </Badge>
          </div>
        </header>

        {/* Body: empty state OR message list */}
        {messages.length === 0 ? (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-2xl mx-auto px-6 py-10 space-y-8">
              {/* Hero */}
              <div className="text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
                  <Stethoscope size={26} className="text-primary" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight">Clinical Symptom Triage</h1>
                <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                  Describe your patient&apos;s presentation, attach clinical images, or ask about
                  medications. Receive differential diagnoses, triage guidance, and drug interaction
                  checks powered by Google Gemini.
                </p>
              </div>

              {/* Divider */}
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-background px-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Sample cases
                  </span>
                </div>
              </div>

              {/* Suggestion cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTIONS.map(({ icon: Icon, label, text }) => (
                  <button
                    key={label}
                    onClick={() => handleSend(text)}
                    className="flex items-start gap-3 p-4 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-accent/50 text-left transition-all group shadow-sm"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-primary/20 transition-colors">
                      <Icon size={15} className="text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-primary mb-0.5 uppercase tracking-wide">{label}</p>
                      <p className="text-sm text-foreground/80 leading-snug">{text}</p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Capabilities row */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2">
                {[
                  { dot: 'bg-emerald-500', label: 'Symptom analysis & differentials' },
                  { dot: 'bg-sky-500',   label: 'Clinical image analysis' },
                  { dot: 'bg-amber-500', label: 'Drug interaction checks' },
                  { dot: 'bg-violet-500', label: 'Care-level triage guidance' },
                ].map(({ dot, label }) => (
                  <span key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={`w-2 h-2 rounded-full ${dot} inline-block`} />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <MessageList messages={messages} isLoading={isLoading} />
        )}

        {/* Input */}
        <ChatInput onSend={handleSend} isLoading={isLoading} />
      </div>
    </div>
  );
}

