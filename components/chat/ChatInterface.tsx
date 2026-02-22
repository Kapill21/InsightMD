'use client';

import { useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DynamicToolUIPart, UIMessage } from 'ai';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { ExportToEmrButton } from './ExportToEmrButton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Activity, ChevronRight, FlaskConical, Home, Pill, ShieldCheck, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TriageAssessment } from '@/types/chat';

const CHAT_CACHE_KEY = 'insightmd.chat.v1';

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
  const { messages, sendMessage, status, error, setMessages } = useChat();
  const hasLoadedCacheRef = useRef(false);
  const lastHandledErrorRef = useRef<string>('');
  const isLoading = status === 'streaming' || status === 'submitted';
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const getMessageText = (message: UIMessage): string =>
    message.parts
      .filter((part) => part.type === 'text')
      .map((part) => (part.type === 'text' ? part.text : ''))
      .join('\n')
      .trim();

  const findLatestTriage = (items: UIMessage[]): TriageAssessment | undefined => {
    for (let i = items.length - 1; i >= 0; i--) {
      const message = items[i];
      for (const part of message.parts) {
        if (part.type !== 'dynamic-tool') continue;
        const dynamicPart = part as DynamicToolUIPart;
        if (
          dynamicPart.toolName === 'set_triage_level' &&
          dynamicPart.state === 'output-available'
        ) {
          return (
            dynamicPart as Extract<DynamicToolUIPart, { state: 'output-available' }>
          ).output as TriageAssessment;
        }
      }
    }
    return undefined;
  };

  const buildExportPayload = (items: UIMessage[]) => {
    const transcript = items
      .map((message) => {
        const text = getMessageText(message);
        if (!text) return null;
        const speaker = message.role === 'assistant' ? 'assistant' : 'patient_or_clinician';
        return `${speaker}: ${text}`;
      })
      .filter((line): line is string => Boolean(line))
      .join('\n\n');

    const latestAssistant = [...items]
      .reverse()
      .find((message) => message.role === 'assistant' && getMessageText(message).length > 0);
    const latestUser = [...items]
      .reverse()
      .find((message) => message.role === 'user' && getMessageText(message).length > 0);
    const triage = findLatestTriage(items);

    const subjective = latestUser ? getMessageText(latestUser) : '';
    const objective = triage
      ? `Triage level: ${triage.level}. Timeframe: ${triage.timeframe}. Reasoning: ${triage.reasoning}`
      : '';
    const assessment = triage?.primaryConcern ?? (latestAssistant ? getMessageText(latestAssistant) : '');
    const plan = triage?.timeframe ?? 'Follow clinical judgment and local protocol.';

    const conditions = triage?.primaryConcern ? [triage.primaryConcern] : [];
    const keyObservations = [
      triage?.level ? `Triage level: ${triage.level}` : null,
      triage?.timeframe ? `Recommended timeframe: ${triage.timeframe}` : null,
      triage?.reasoning ? `Clinical rationale: ${triage.reasoning}` : null,
    ].filter((value): value is string => Boolean(value));

    return {
      patientName: null,
      patientAge: null,
      transcript,
      soapNote: {
        subjective,
        objective,
        assessment,
        plan,
      },
      conditions,
      keyObservations,
      generatedAt: new Date().toISOString(),
    };
  };

  const handleExportToEmr = async () => {
    if (messages.length === 0 || isExporting) return;
    setIsExporting(true);
    setToast(null);

    try {
      const payload = buildExportPayload(messages);
      const response = await fetch('/api/emr/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error || 'Failed to export visit summary to EMR.');
      }

      setToast({
        type: 'success',
        message: 'Visit summary exported to EMR successfully.',
      });
    } catch (exportError) {
      const message =
        exportError instanceof Error ? exportError.message : 'Failed to export visit summary to EMR.';
      setToast({ type: 'error', message });
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    try {
      const cached = localStorage.getItem(CHAT_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as UIMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore malformed cache and continue with empty chat.
    } finally {
      hasLoadedCacheRef.current = true;
    }
  }, [setMessages]);

  useEffect(() => {
    if (!hasLoadedCacheRef.current) return;
    try {
      localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage errors (private mode, quota exceeded, etc.)
    }
  }, [messages]);

  const handleSend = (text: string, files?: FileList) => {
    if (!text && !files) return;
    sendMessage({ text, files });
  };

  const handleGoHome = () => {
    setMessages([]);
    try {
      localStorage.removeItem(CHAT_CACHE_KEY);
    } catch {
      // Ignore storage errors.
    }
  };

  useEffect(() => {
    if (!error?.message) return;
    if (lastHandledErrorRef.current === error.message) return;

    const isQuotaError = /quota exceeded|exceeded your current quota|429|resource_exhausted/i.test(
      error.message,
    );

    if (!isQuotaError) {
      lastHandledErrorRef.current = error.message;
      return;
    }

    const fallback: UIMessage = {
      id: `fallback-${Date.now()}`,
      role: 'assistant',
      parts: [
        {
          type: 'text',
          text:
            'Google Gemini quota is currently exhausted, so live AI generation is temporarily unavailable. I can still help with a safe fallback: share age, key symptoms, duration, severity (1–10), medications, allergies, and red flags (chest pain, shortness of breath, confusion, severe bleeding). I will provide structured triage guidance while quota is restored.',
        },
      ],
    };

    setMessages((prev) => {
      const alreadyAdded = prev.some((message) => message.id === fallback.id);
      return alreadyAdded ? prev : [...prev, fallback];
    });

    lastHandledErrorRef.current = error.message;
  }, [error, setMessages]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* ── Left Sidebar ─────────────────────────────────────────── */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        {/* Brand */}
        <button
          type="button"
          onClick={handleGoHome}
          className="w-full flex items-center gap-2.5 px-5 py-4 border-b border-sidebar-border hover:bg-sidebar-accent/40 transition-colors text-left"
          title="Home"
        >
          <div className="w-8 h-8 rounded-md bg-sidebar-primary/20 flex items-center justify-center">
            <Home size={16} className="text-sidebar-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">InsightMD</p>
            <p className="text-[10px] text-sidebar-foreground/50 leading-none mt-0.5">Clinical Assistant</p>
          </div>
        </button>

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
        <header className="sticky top-0 z-20 flex items-center justify-between px-5 py-3 bg-card border-b border-border shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            {/* Mobile brand */}
            <button
              type="button"
              onClick={handleGoHome}
              className="flex lg:hidden items-center gap-2"
              title="Home"
            >
              <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center">
                <Home size={14} className="text-primary" />
              </div>
              <span className="text-sm font-semibold">InsightMD</span>
            </button>

            {/* Breadcrumb on desktop */}
            <div className="hidden lg:flex items-center gap-1.5 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Symptom Triage</span>
              <ChevronRight size={14} />
              <span>New Consultation</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ExportToEmrButton
              onClick={handleExportToEmr}
              isLoading={isExporting}
              disabled={messages.length === 0 || isLoading}
            />
            <Badge variant="outline" className="text-[10px] border-green-300 text-green-700 bg-green-50 gap-1 px-2 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
              Groq Llama 3.3 70B
            </Badge>
            <Badge variant="outline" className="text-[10px] border-blue-300 text-blue-700 bg-blue-50 gap-1 px-2 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />
              Voice Dictation
            </Badge>
          </div>
        </header>

        {/* Body: empty state OR message list */}
        {toast && (
          <div className="fixed right-4 top-16 z-50 w-[min(26rem,calc(100vw-2rem))]">
            <Alert
              variant={toast.type === 'error' ? 'destructive' : 'default'}
              className="border shadow-md bg-card"
            >
              <AlertTitle>{toast.type === 'success' ? 'EMR Export Complete' : 'EMR Export Failed'}</AlertTitle>
              <AlertDescription>{toast.message}</AlertDescription>
            </Alert>
          </div>
        )}

        {error && (
          <div className="mx-4 mt-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            Response failed: {error.message}
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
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
                  checks powered by Groq.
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

