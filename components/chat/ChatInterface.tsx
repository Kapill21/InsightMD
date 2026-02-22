'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { UIMessage } from 'ai';
import Link from 'next/link';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import {
  Activity,
  ChevronRight,
  Clock3,
  FileText,
  FlaskConical,
  Home,
  Loader2,
  MessageSquarePlus,
  Moon,
  Send,
  Settings,
  ShieldCheck,
  Stethoscope,
  Sun,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTheme } from 'next-themes';
import {
  isSoapChatDisplayRequest,
  isSoapExportRequest,
  isSoapGenerationRequest,
  looksLikeSoapPayload,
} from '@/lib/emr/detection';

const CHAT_SESSIONS_KEY = 'insightmd.chat.sessions.v1';
const ACTIVE_CHAT_ID_KEY = 'insightmd.chat.active.v1';

interface StoredChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: UIMessage[];
}

type EmrExportApiResponse = {
  ok?: boolean;
  skipped?: boolean;
  error?: string;
  fhirStatus?: number;
  soapNoteText?: string;
  responseBody?: {
    entry?: Array<{
      response?: {
        location?: string;
        lastModified?: string;
      };
    }>;
  };
};

type ExportSummary = {
  documentId?: string;
  encounterId?: string;
  patientId?: string;
  timestamp?: string;
};

const ALL_SUGGESTIONS = [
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
  {
    icon: FileText,
    label: 'Dictate EMR',
    text: 'Patient is a 52-year-old male presenting with chest tightness and shortness of breath for 2 days. BP 145/92, HR 88, O2 sat 96%. History of hypertension and type 2 diabetes on lisinopril 10mg and metformin 500mg. Please generate a SOAP note.',
  },
  {
    icon: Activity,
    label: 'Chest pain',
    text: 'I have been having sharp chest pain on the left side for the past hour, worse when I breathe in',
  },
  {
    icon: FlaskConical,
    label: 'Medication check',
    text: 'Is it safe to take warfarin with aspirin and omeprazole?',
  },
  {
    icon: Stethoscope,
    label: 'Pediatric fever',
    text: 'My 4-year-old has had a fever of 103°F for 2 days with no other symptoms',
  },
  {
    icon: ShieldCheck,
    label: 'Wound assessment',
    text: "I cut my hand on glass yesterday and the wound looks red and swollen today — I'll send a photo",
  },
  {
    icon: FileText,
    label: 'Discharge summary',
    text: 'Please structure this discharge note: 68F admitted with acute exacerbation of COPD, treated with nebulizers and steroids, discharged on prednisone taper and increased Spiriva.',
  },
  {
    icon: Activity,
    label: 'Abdominal pain',
    text: 'I have pain in my lower right abdomen that started last night — 7/10 severity, no fever yet',
  },
  {
    icon: Stethoscope,
    label: 'Chronic condition',
    text: 'I have type 2 diabetes and my blood sugar has been running 250–300 despite taking metformin. What should I do?',
  },
];

function pickRandom<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function parseExportSummary(payload: EmrExportApiResponse): ExportSummary {
  const entries = payload.responseBody?.entry ?? [];
  const locations = entries
    .map((entry) => entry.response?.location)
    .filter((location): location is string => Boolean(location));

  const getIdByType = (resourceType: string): string | undefined => {
    const match = locations.find((location) => location.startsWith(`${resourceType}/`));
    if (!match) return undefined;
    return match.split('/')[1];
  };

  const timestamp =
    entries.map((entry) => entry.response?.lastModified).find((value): value is string => Boolean(value)) ??
    new Date().toISOString();

  return {
    documentId: getIdByType('DocumentReference'),
    encounterId: getIdByType('Encounter'),
    patientId: getIdByType('Patient'),
    timestamp,
  };
}

function buildSuccessSummary(payload: EmrExportApiResponse): string {
  const summary = parseExportSummary(payload);

  return [
    'SOAP export completed successfully.',
    `Upload status: success (FHIR ${payload.fhirStatus ?? 200})`,
    `EMR document ID: ${summary.documentId ?? 'not returned'}`,
    `Encounter ID: ${summary.encounterId ?? 'not returned'}`,
    `Patient ID: ${summary.patientId ?? 'not returned'}`,
    `Timestamp: ${summary.timestamp ?? new Date().toISOString()}`,
  ].join('\n');
}

function buildFailureSummary(payload: EmrExportApiResponse | { error?: string }): string {
  return [
    'SOAP export failed.',
    'Upload status: failure',
    `Error: ${payload.error ?? 'Unknown export error.'}`,
    `Timestamp: ${new Date().toISOString()}`,
  ].join('\n');
}

function buildSoapDisplayMessage(soapNoteText: string): string {
  return ['Full SOAP note (as requested):', '', soapNoteText].join('\n');
}

function buildSoapDisplayFailureMessage(error: string): string {
  return [
    'Unable to display the SOAP note in chat.',
    `Reason: ${error}`,
    `Timestamp: ${new Date().toISOString()}`,
  ].join('\n');
}

export function ChatInterface() {
  const { messages, sendMessage, status, error, setMessages } = useChat();
  const hasLoadedCacheRef = useRef(false);
  const lastHandledErrorRef = useRef<string>('');
  const [activeChatId, setActiveChatIdState] = useState<string | null>(null);
  const [sessions, setSessions] = useState<StoredChatSession[]>([]);
  const isLoading = status === 'streaming' || status === 'submitted';
  const [suggestions, setSuggestions] = useState<typeof ALL_SUGGESTIONS>([]);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [emrStatus, setEmrStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [lastSoapText, setLastSoapText] = useState('');
  const [lastExportedSoapNote, setLastExportedSoapNote] = useState('');
  const [isManualEmrExporting, setIsManualEmrExporting] = useState(false);

  const appendAssistantStatusMessage = useCallback((text: string) => {
    const statusMessage: UIMessage = {
      id: `emr-status-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'assistant',
      parts: [{ type: 'text', text }],
    };

    setMessages((prev) => [...prev, statusMessage]);
  }, [setMessages]);

  useEffect(() => {
    setSuggestions(pickRandom(ALL_SUGGESTIONS, 4));
    setMounted(true);
  }, []);

  const buildSessionTitle = (sessionMessages: UIMessage[]): string => {
    const userMessage = sessionMessages.find((message) => message.role === 'user');
    const text = userMessage?.parts
      .filter((part) => part.type === 'text')
      .map((part) => (part.type === 'text' ? part.text : ''))
      .join(' ')
      .trim();

    if (!text) return 'New Consultation';
    return text.length > 52 ? `${text.slice(0, 52)}…` : text;
  };

  const loadSessions = (): StoredChatSession[] => {
    try {
      const raw = localStorage.getItem(CHAT_SESSIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as StoredChatSession[];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((session) => Array.isArray(session.messages));
    } catch {
      return [];
    }
  };

  const createSessionId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const setActiveChatId = (id: string) => {
    setActiveChatIdState(id);
    try {
      localStorage.setItem(ACTIVE_CHAT_ID_KEY, id);
    } catch {
      // Ignore storage errors.
    }
  };

  const startNewChat = () => {
    if (isLoading) return;
    const newId = createSessionId();
    setActiveChatId(newId);
    setMessages([]);
  };

  const switchToChat = (chatId: string) => {
    if (isLoading) return;
    const session = sessions.find((item) => item.id === chatId);
    if (!session) return;
    setActiveChatId(chatId);
    setMessages(session.messages);
  };

  const deleteChat = useCallback((chatId: string) => {
    if (isLoading) return;
    if (sessions.length <= 1) return;

    const next = sessions.filter((session) => session.id !== chatId);

    try {
      localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }

    setSessions(next);

    if (activeChatId === chatId) {
      const fallback = [...next].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (fallback) {
        setActiveChatId(fallback.id);
        setMessages(fallback.messages);
      } else {
        const freshId = createSessionId();
        setActiveChatId(freshId);
        setMessages([]);
      }
    }
  }, [isLoading, sessions, activeChatId, setMessages]);

  const sortedSessions = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);

  useEffect(() => {
    const cachedSessions = loadSessions();
    setSessions(cachedSessions);

    try {
      const activeId = localStorage.getItem(ACTIVE_CHAT_ID_KEY);
      const activeSession = activeId
        ? cachedSessions.find((session) => session.id === activeId)
        : cachedSessions[0];

      if (activeSession) {
        setActiveChatIdState(activeSession.id);
        setMessages(activeSession.messages);
      } else {
        const freshId = createSessionId();
        setActiveChatId(freshId);
        setMessages([]);
      }
    } catch {
      const freshId = createSessionId();
      setActiveChatId(freshId);
      setMessages([]);
    } finally {
      hasLoadedCacheRef.current = true;
    }
  }, [setMessages]);

  useEffect(() => {
    if (!hasLoadedCacheRef.current) return;

    if (!activeChatId) return;

    const chatId = activeChatId;

    const title = buildSessionTitle(messages);

    setSessions((prev) => {
      const existingSession = prev.find((session) => session.id === chatId);
      const previousSnapshot = existingSession ? JSON.stringify(existingSession.messages) : '';
      const currentSnapshot = JSON.stringify(messages);
      const messagesChanged = previousSnapshot !== currentSnapshot;

      const nextSession: StoredChatSession = {
        id: chatId,
        title,
        updatedAt: messagesChanged ? Date.now() : existingSession?.updatedAt ?? Date.now(),
        messages,
      };

      const index = prev.findIndex((session) => session.id === chatId);
      const updatedSessions =
        index >= 0
          ? prev.map((session, i) => (i === index ? nextSession : session))
          : [nextSession, ...prev];

      try {
        localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(updatedSessions));
      } catch {
        // Ignore storage errors.
      }

      return updatedSessions;
    });
  }, [messages, activeChatId]);

  const handleSend = (text: string, files?: FileList) => {
    if (!text && !files) return;

    if (!activeChatId) {
      setActiveChatId(createSessionId());
    }

    const triggerAutoExport = (sourceText: string, appendSkippedFailureMessage = false) => {
      void (async () => {
        try {
          const response = await fetch('/api/emr/auto-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: sourceText }),
          });
          const data = (await response.json()) as EmrExportApiResponse;

          if (response.ok && data.ok) {
            setEmrStatus({
              kind: 'success',
              message: `Auto-exported to EMR (status ${data.fhirStatus ?? 200}).`,
            });
            setLastExportedSoapNote(data.soapNoteText ?? sourceText);
            appendAssistantStatusMessage(buildSuccessSummary(data));
            return;
          }

          if (data.skipped) {
            if (appendSkippedFailureMessage) {
              appendAssistantStatusMessage(
                buildFailureSummary({ error: 'SOAP export skipped: no SOAP payload detected.' }),
              );
            }
            return;
          }

          setEmrStatus({
            kind: 'error',
            message: data.error ?? 'Auto-export to EMR failed.',
          });
          appendAssistantStatusMessage(buildFailureSummary(data));
        } catch (error) {
          const errorText =
            error instanceof Error ? error.message : 'Auto-export to EMR failed.';

          setEmrStatus({
            kind: 'error',
            message: errorText,
          });
          appendAssistantStatusMessage(buildFailureSummary({ error: errorText }));
        }
      })();
    };

    // Deterministic path for explicit "send/upload/export SOAP" commands:
    // skip LLM response and always post concrete export status into chat.
    if (text && isSoapChatDisplayRequest(text) && (!files || files.length === 0)) {
      const userMessage: UIMessage = {
        id: `user-direct-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [{ type: 'text', text }],
      };
      setMessages((prev) => [...prev, userMessage]);

      const soapToDisplay = lastExportedSoapNote || (looksLikeSoapPayload(lastSoapText) ? lastSoapText : '');
      if (!soapToDisplay) {
        appendAssistantStatusMessage(
          buildSoapDisplayFailureMessage(
            'No SOAP note is available in memory yet. Generate or export one first, then ask to display it in chat.',
          ),
        );
        return;
      }

      appendAssistantStatusMessage(buildSoapDisplayMessage(soapToDisplay));
      return;
    }

    // Deterministic path for explicit "send/upload/export SOAP" commands:
    // skip LLM response and always post concrete export status into chat.
    if (text && isSoapExportRequest(text) && (!files || files.length === 0)) {
      const exportSourceText =
        looksLikeSoapPayload(text) || isSoapGenerationRequest(text) ? text : lastSoapText;

      const userMessage: UIMessage = {
        id: `user-direct-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [{ type: 'text', text }],
      };
      setMessages((prev) => [...prev, userMessage]);

      if (!exportSourceText) {
        const errorText =
          'No SOAP note is available to export. Paste a SOAP note or ask me to generate one first.';
        setEmrStatus({ kind: 'error', message: errorText });
        appendAssistantStatusMessage(buildFailureSummary({ error: errorText }));
        return;
      }

      setLastSoapText(exportSourceText);
      triggerAutoExport(exportSourceText, true);
      return;
    }

    if (text && (looksLikeSoapPayload(text) || isSoapGenerationRequest(text))) {
      setLastSoapText(text);
      triggerAutoExport(text);
    }

    sendMessage({ text, files });
  };

  const handleManualEmrExport = useCallback(async () => {
    if (isManualEmrExporting || !lastSoapText) return;

    setIsManualEmrExporting(true);
    setEmrStatus(null);
    try {
      const response = await fetch('/api/emr/auto-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: lastSoapText }),
      });
      const data = (await response.json()) as EmrExportApiResponse;

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? 'Export to EMR failed.');
      }

      setEmrStatus({
        kind: 'success',
        message: `Exported to EMR (status ${data.fhirStatus ?? 200}).`,
      });
      setLastExportedSoapNote(data.soapNoteText ?? lastSoapText);
      appendAssistantStatusMessage(buildSuccessSummary(data));
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Export to EMR failed.';

      setEmrStatus({
        kind: 'error',
        message: errorText,
      });
      appendAssistantStatusMessage(buildFailureSummary({ error: errorText }));
    } finally {
      setIsManualEmrExporting(false);
    }
  }, [appendAssistantStatusMessage, isManualEmrExporting, lastSoapText]);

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
            'Featherless model quota is currently exhausted, so live AI generation is temporarily unavailable. I can still help with a safe fallback: share age, key symptoms, duration, severity (1–10), medications, allergies, and red flags (chest pain, shortness of breath, confusion, severe bleeding). I will provide structured triage guidance while quota is restored.',
        },
      ],
    };

    setMessages((prev) => {
      const alreadyAdded = prev.some((message) => message.id === fallback.id);
      return alreadyAdded ? prev : [...prev, fallback];
    });

    lastHandledErrorRef.current = error.message;
  }, [error, setMessages]);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="hidden lg:flex flex-col w-72 shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <button
          type="button"
          onClick={startNewChat}
          className="w-full flex items-center gap-2.5 px-5 py-4 border-b border-sidebar-border hover:bg-sidebar-accent/70 active:scale-[0.99] transition-all text-left cursor-pointer"
          title="Start new chat"
        >
          <div className="w-8 h-8 rounded-md bg-sidebar-primary/25 ring-1 ring-sidebar-primary/40 flex items-center justify-center shadow-sm">
            <Home size={16} className="text-sidebar-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">InsightMD</p>
            <p className="text-[10px] text-sidebar-foreground/50 leading-none mt-0.5">Clinical Assistant</p>
          </div>
        </button>

        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={startNewChat}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-1.5 rounded-md bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold px-3 py-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <MessageSquarePlus size={14} />
            New Chat
          </button>
        </div>

        <div className="px-3 py-4">
          <div className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm bg-sidebar-accent text-sidebar-accent-foreground font-medium">
            <Activity size={15} />
            Symptom Triage
          </div>
        </div>

        <div className="px-3 pb-3 border-t border-sidebar-border/70 pt-3 flex-1 min-h-0">
          <div className="flex items-center gap-1.5 px-1.5 mb-2 text-[11px] font-semibold uppercase tracking-wide text-sidebar-foreground/60">
            <Clock3 size={12} />
            Recent Chats
          </div>
          <div className="space-y-1.5 h-full overflow-y-auto pr-1 pb-2">
            {sortedSessions.slice(0, 20).map((session) => {
              const isActive = activeChatId === session.id;
              return (
                <div
                  key={session.id}
                  className={`rounded-md border transition-colors ${
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground border-sidebar-ring/40'
                      : 'bg-transparent text-sidebar-foreground/70 border-transparent hover:bg-sidebar-accent/40 hover:text-sidebar-foreground'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchToChat(session.id)}
                    className="w-full text-left px-3 pt-2.5 pb-1"
                    title={session.title}
                  >
                    <p className="text-sm font-medium truncate">{session.title}</p>
                    <p className="text-xs text-sidebar-foreground/50 mt-0.5">
                      {new Date(session.updatedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </p>
                  </button>

                  <div className="px-3 pb-2.5 pt-1 flex justify-end">
                    {sortedSessions.length > 1 && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => deleteChat(session.id)}
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-sidebar-border/60 hover:border-destructive/40 hover:text-destructive transition-colors disabled:opacity-50"
                        title="Delete chat"
                      >
                        <Trash2 size={12} />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {sortedSessions.length === 0 && (
              <p className="text-[11px] text-sidebar-foreground/45 px-2 py-1">No saved chats yet</p>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-sidebar-border">
          <p className="text-[10px] text-sidebar-foreground/40 leading-relaxed">
            For clinical decision support only. Not a substitute for physician judgment.
          </p>
        </div>
      </aside>

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <header className="sticky top-0 z-20 flex items-center justify-between px-5 py-3 bg-card border-b border-border shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={startNewChat}
              className="flex lg:hidden items-center gap-2 rounded-md px-2.5 py-1.5 border border-border bg-card hover:bg-accent/40 transition-colors"
              title="New chat"
            >
              <div className="w-7 h-7 rounded-md bg-primary/15 ring-1 ring-primary/25 flex items-center justify-center">
                <Home size={14} className="text-primary" />
              </div>
              <span className="text-sm font-semibold">InsightMD</span>
            </button>

            <div className="hidden lg:flex items-center gap-1.5 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Symptom Triage</span>
              <ChevronRight size={14} />
              <span>New Consultation</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualEmrExport}
              disabled={isManualEmrExporting || !lastSoapText}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-foreground hover:bg-accent/40 transition-colors disabled:opacity-50"
              title={lastSoapText ? 'Export latest SOAP input to EMR' : 'Send SOAP data first'}
            >
              {isManualEmrExporting ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Send size={13} />
              )}
              Export Last SOAP
            </button>
            <Link
              href="/settings/emr"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-foreground hover:bg-accent/40 transition-colors"
              title="Open EMR settings"
            >
              <Settings size={13} />
              EMR Settings
            </Link>
            <Badge
              variant="outline"
              className="text-[10px] border-green-300 text-green-700 bg-green-50 gap-1 px-2 py-0.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
              Featherless Gemma 3 27B
            </Badge>
            <Badge
              variant="outline"
              className="text-[10px] border-blue-300 text-blue-700 bg-blue-50 gap-1 px-2 py-0.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />
              Voice Dictation
            </Badge>
            {mounted && (
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                className="w-8 h-8 rounded-md border border-border bg-card flex items-center justify-center hover:bg-accent/50 transition-colors"
                title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {resolvedTheme === 'dark' ? (
                  <Sun size={14} className="text-muted-foreground" />
                ) : (
                  <Moon size={14} className="text-muted-foreground" />
                )}
              </button>
            )}
          </div>
        </header>

        {error && (
          <div className="mx-4 mt-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            Response failed: {error.message}
          </div>
        )}

        {emrStatus && (
          <div
            className={`mx-4 mt-4 rounded-lg border px-3 py-2 text-xs ${
              emrStatus.kind === 'success'
                ? 'border-green-300 bg-green-50 text-green-700'
                : 'border-destructive/25 bg-destructive/10 text-destructive'
            }`}
          >
            {emrStatus.message}
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex-1 min-h-0 flex flex-col justify-center overflow-y-auto">
            <div className="max-w-2xl w-full mx-auto px-6 py-6 space-y-5">
              <div className="text-center space-y-2">
                <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
                  <Stethoscope size={20} className="text-primary" />
                </div>
                <h1 className="text-xl font-semibold tracking-tight">Clinical Symptom Triage</h1>
                <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
                  Describe your patient&apos;s presentation, attach clinical images, or ask about
                  medications. Receive differential diagnoses, triage guidance, and drug interaction
                  checks powered by Featherless.
                </p>
              </div>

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

              <div className="grid grid-cols-2 gap-2.5">
                {suggestions.map(({ icon: Icon, label, text }: typeof ALL_SUGGESTIONS[number]) => (
                  <button
                    key={label}
                    onClick={() => handleSend(text)}
                    className="flex items-start gap-3 p-3 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-accent/50 text-left transition-all group shadow-sm"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-primary/20 transition-colors">
                      <Icon size={15} className="text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-primary mb-0.5 uppercase tracking-wide">
                        {label}
                      </p>
                      <p className="text-sm text-foreground/80 leading-snug line-clamp-2">{text}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <MessageList messages={messages} isLoading={isLoading} />
        )}

        <ChatInput onSend={handleSend} isLoading={isLoading} />
      </div>
    </div>
  );
}
