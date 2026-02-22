'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useChat } from '@ai-sdk/react';
import { UIMessage } from 'ai';
import { useUser, SignOutButton, SignInButton } from '@clerk/nextjs';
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
  LogOut,
  Menu,
  Mic,
  Moon,
  Send,
  Settings,
  ShieldCheck,
  Stethoscope,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  isSoapChatDisplayRequest,
  isSoapExportRequest,
  isSoapGenerationRequest,
  looksLikeSoapPayload,
  hasPatientDataForGeneration,
} from '@/lib/emr/detection';
import { saveChat, loadChat, getUserChats, deleteChat as deleteSupabaseChat } from '@/lib/supabase/chats';
import { compressImages, createFileList } from '@/lib/utils/image-compression';

const CHAT_SESSIONS_KEY = 'insightmd.chat.sessions.v1';
const ACTIVE_CHAT_ID_KEY = 'insightmd.chat.active.v1';
const INPUT_MODE_KEY = 'insightmd.chat.input-mode.v1';

interface EmrExportApiResponse {
  ok?: boolean;
  fhirStatus?: number;
  soapNoteText?: string;
  skipped?: boolean;
  error?: string;
  responseBody?: {
    entry?: Array<{
      response?: {
        location?: string;
        lastModified?: string;
      };
    }>;
  };
}

type InputMode = 'triage' | 'speech-to-text';

interface AutoExportRequestOptions {
  forceGeneration?: boolean;
  sourceType?: 'dictation' | 'interview' | 'document' | 'mixed';
}

interface ExportSummary {
  documentId?: string;
  encounterId?: string;
  patientId?: string;
  timestamp: string;
}

interface StoredChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: UIMessage[];
}

interface Suggestion {
  icon: React.ElementType;
  label: string;
  text: string;
}

const SUGGESTION_POOL: Suggestion[] = [
  { icon: Activity,     label: 'Symptom onset',      text: 'I have a severe headache that started suddenly about 2 hours ago' },
  { icon: FlaskConical, label: 'Drug interaction',    text: 'Can I take ibuprofen with lisinopril and metformin?' },
  { icon: Stethoscope,  label: 'Ongoing illness',     text: 'My throat has been sore for 3 days with a fever of 101 F' },
  { icon: ShieldCheck,  label: 'Image analysis',      text: "I have a rash on my forearm - I'll attach a photo" },
  { icon: Activity,     label: 'Chest pain',          text: 'I have been having sharp chest pain on the left side for the past hour, worse when I breathe in' },
  { icon: FlaskConical, label: 'Medication check',    text: 'Is it safe to take warfarin with aspirin and omeprazole?' },
  { icon: Stethoscope,  label: 'Pediatric fever',     text: 'My 4-year-old has had a fever of 103 F for 2 days with no other symptoms' },
  { icon: ShieldCheck,  label: 'Wound assessment',    text: "I cut my hand on glass yesterday and the wound looks red and swollen today - I'll send a photo" },
  { icon: FileText,     label: 'Discharge summary',   text: 'Please structure this discharge note: 68F admitted with acute exacerbation of COPD, treated with nebulizers and steroids, discharged on prednisone taper and increased Spiriva.' },
  { icon: Activity,     label: 'Abdominal pain',      text: 'I have pain in my lower right abdomen that started last night - 7/10 severity, no fever yet' },
  { icon: Stethoscope,  label: 'Chronic condition',   text: 'I have type 2 diabetes and my blood sugar has been running 250-300 despite taking metformin. What should I do?' },
  { icon: FlaskConical, label: 'Antibiotic query',    text: 'What is the first-line antibiotic for a community-acquired pneumonia in an otherwise healthy adult?' },
  { icon: Activity,     label: 'Dizziness',           text: 'I have been feeling dizzy and lightheaded when I stand up, especially in the morning' },
  { icon: Stethoscope,  label: 'Back pain',           text: 'I have had lower back pain for a week after lifting something heavy - no leg numbness or weakness' },
  { icon: ShieldCheck,  label: 'Allergic reaction',   text: 'I took amoxicillin and developed hives within an hour - is this a penicillin allergy?' },
  { icon: FileText,     label: 'SOAP note',           text: 'Patient is a 52-year-old male presenting with chest tightness and shortness of breath for 2 days. BP 145/92, HR 88, O2 sat 96%. History of HTN and T2DM. Please generate a SOAP note.' },
  { icon: Activity,     label: 'Shortness of breath', text: 'I have been short of breath climbing stairs for the past week, no chest pain or fever' },
  { icon: FlaskConical, label: 'Statin side effects', text: 'I started atorvastatin 3 weeks ago and now have muscle aches in my thighs - should I stop?' },
  { icon: Stethoscope,  label: 'UTI symptoms',        text: 'I have burning when I urinate and need to go very frequently - started yesterday' },
  { icon: Activity,     label: 'Pediatric rash',      text: 'My 7-year-old has a red bumpy rash on both cheeks and a mild fever - started this morning' },
];

function pickRandom(arr: Suggestion[], count: number): Suggestion[] {
  return [...arr].sort(() => Math.random() - 0.5).slice(0, count);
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

function getTextFromMessage(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('\n')
    .trim();
}

function dedupeMessages(messages: UIMessage[]): UIMessage[] {
  return messages.filter((msg, index, arr) => arr.findIndex((m) => m.id === msg.id) === index);
}

function hasSoapContextInChat(messages: UIMessage[]): boolean {
  return messages.some((message) => {
    const text = getTextFromMessage(message);
    if (!text) return false;

    return (
      looksLikeSoapPayload(text) ||
      isSoapGenerationRequest(text) ||
      isSoapExportRequest(text) ||
      isSoapChatDisplayRequest(text) ||
      /\bsoap(?:\s+note)?\b/i.test(text)
    );
  });
}

export function ChatInterface() {
  const { user, isLoaded } = useUser();
  const { messages, sendMessage, status, error, setMessages, stop } = useChat();
  const hasLoadedCacheRef = useRef(false);
  const lastHandledErrorRef = useRef<string>('');
  const processedMessageIdsRef = useRef<Set<string>>(new Set());
  const [activeChatId, setActiveChatIdState] = useState<string | null>(null);
  const [sessions, setSessions] = useState<StoredChatSession[]>([]);
  const isLoading = status === 'streaming' || status === 'submitted';
  const [suggestions, setSuggestions] = useState<Suggestion[]>(() => SUGGESTION_POOL.slice(0, 4));
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [emrStatus, setEmrStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [lastSoapText, setLastSoapText] = useState('');
  const [lastExportedSoapNote, setLastExportedSoapNote] = useState('');
  const [isManualEmrExporting, setIsManualEmrExporting] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [newChatModePickerOpen, setNewChatModePickerOpen] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('triage');
  const userMenuRef = useRef<HTMLDivElement>(null);
  const hasSoapContext = useMemo(() => hasSoapContextInChat(messages), [messages]);

  const appendAssistantStatusMessage = useCallback((text: string) => {
    const statusMessage: UIMessage = {
      id: `emr-status-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'assistant',
      parts: [{ type: 'text', text }],
    };

    setMessages((prev) => [...prev, statusMessage]);
  }, [setMessages]);

  const triggerAutoExport = useCallback(
    (
      sourceText: string,
      appendSkippedFailureMessage = false,
      options?: AutoExportRequestOptions,
    ) => {
      void (async () => {
        try {
          const response = await fetch('/api/emr/auto-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: sourceText,
              forceGeneration: options?.forceGeneration,
              sourceType: options?.sourceType,
            }),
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
    },
    [appendAssistantStatusMessage],
  );

  useEffect(() => {
    setMounted(true);

    try {
      const savedInputMode = localStorage.getItem(INPUT_MODE_KEY);
      if (savedInputMode === 'triage' || savedInputMode === 'speech-to-text') {
        setInputMode(savedInputMode);
      }
    } catch (error) {
      console.error('Error reading input mode preference:', error);
    }
  }, []);

  useEffect(() => {
    if (!mounted) return;

    try {
      localStorage.setItem(INPUT_MODE_KEY, inputMode);
    } catch (error) {
      console.error('Error saving input mode preference:', error);
    }
  }, [inputMode, mounted]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!newChatModePickerOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNewChatModePickerOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newChatModePickerOpen]);

  useEffect(() => {
    if (!mounted) return;
    if (messages.length === 0) {
      setSuggestions(pickRandom(SUGGESTION_POOL, 4));
    }
  }, [messages.length, mounted]);

  useEffect(() => {
    if (!emrStatus) return;

    const timeoutId = window.setTimeout(() => {
      setEmrStatus(null);
    }, 3000);

    return () => window.clearTimeout(timeoutId);
  }, [emrStatus]);

  const buildSessionTitle = (sessionMessages: UIMessage[]): string => {
    const userMessage = sessionMessages.find((message) => message.role === 'user');
    const text = userMessage?.parts
      .filter((part) => part.type === 'text')
      .map((part) => (part.type === 'text' ? part.text : ''))
      .join(' ')
      .trim();

    if (!text) return 'New Consultation';
    return text.length > 52 ? `${text.slice(0, 52)}...` : text;
  };

  const createSessionId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const setActiveChatId = (id: string) => {
    setActiveChatIdState(id);
  };

  const switchToChat = async (chatId: string) => {
    if (isLoading || !user?.id) return;
    const session = sessions.find((item) => item.id === chatId);
    if (!session) return;
    
    try {
      // Load full chat with messages from Supabase
      const fullChat = await loadChat(user.id, chatId);
      if (fullChat) {
        setActiveChatId(chatId);
        setMessages(dedupeMessages(fullChat.messages));
        if (!hasSoapContextInChat(fullChat.messages)) {
          setLastSoapText('');
          setLastExportedSoapNote('');
        }
      } else {
        setActiveChatId(chatId);
        setMessages([]);
        setLastSoapText('');
        setLastExportedSoapNote('');
      }
    } catch (error) {
      console.error('Error loading chat:', error);
      setActiveChatId(chatId);
      setMessages([]);
      setLastSoapText('');
      setLastExportedSoapNote('');
    }
  };

  const deleteChat = useCallback(async (chatId: string) => {
    if (isLoading || !user?.id) return;
    if (sessions.length <= 1) return;

    try {
      await deleteSupabaseChat(user.id, chatId);
      
      const next = sessions.filter((session) => session.id !== chatId);
      setSessions(next);

      if (activeChatId === chatId) {
        const fallback = [...next].sort((a, b) => 
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        )[0];
        if (fallback) {
          setActiveChatId(fallback.id);
          setMessages(fallback.messages);
        } else {
          const freshId = createSessionId();
          setActiveChatId(freshId);
          setMessages([]);
        }
      }
    } catch (error) {
      console.error('Error deleting chat:', error);
    }
  }, [isLoading, sessions, activeChatId, setMessages, user?.id]);

  const sortedSessions = [...sessions].sort((a, b) => 
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const startNewConsultation = useCallback(
    (mode: InputMode) => {
      if (isLoading) return;

      const freshId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const now = new Date().toISOString();

      setInputMode(mode);
      setActiveChatIdState(freshId);
      setMessages([]);
      setEmrStatus(null);
      setLastSoapText('');
      setLastExportedSoapNote('');
      processedMessageIdsRef.current.clear();
      setNewChatModePickerOpen(false);
      setMobileSidebarOpen(false);

      if (user?.id) {
        setSessions((prev) => [
          {
            id: freshId,
            title: 'New Consultation',
            updatedAt: now,
            messages: [],
          },
          ...prev.filter((session) => session.id !== freshId),
        ]);
        return;
      }

      try {
        localStorage.removeItem('insightmd_guest_messages');
      } catch (storageError) {
        console.error('Error clearing guest chat cache:', storageError);
      }
    },
    [isLoading, setMessages, user?.id],
  );

  const openNewChatModePicker = useCallback(
    (closeMobileSidebar = false) => {
      if (isLoading) return;
      setNewChatModePickerOpen(true);
      if (closeMobileSidebar) {
        setMobileSidebarOpen(false);
      }
    },
    [isLoading],
  );

  // Load sessions (from Supabase if logged in, or localStorage if not)
  useEffect(() => {
    if (!isLoaded) return;

    const loadChats = async () => {
      try {
        if (user?.id) {
          // Logged in: load from Supabase
          const userChats = await getUserChats(user.id);
          if (userChats.length > 0) {
            const formattedChats: StoredChatSession[] = userChats.map((chat: {
              id: string;
              title: string;
              updated_at: string;
            }) => ({
              id: chat.id,
              title: chat.title,
              updatedAt: chat.updated_at,
              messages: [],
            }));
            setSessions(formattedChats);
            setActiveChatIdState(formattedChats[0].id);
            
            // Load the first chat's messages
            const firstChat = await loadChat(user.id, formattedChats[0].id);
            if (firstChat) {
              setMessages(dedupeMessages(firstChat.messages));
            }
          } else {
            const freshId = createSessionId();
            setActiveChatId(freshId);
            setMessages([]);
          }
        } else {
          // Not logged in: load from localStorage
          try {
            const cachedMessages = localStorage.getItem('insightmd_guest_messages');
            if (cachedMessages) {
              setMessages(dedupeMessages(JSON.parse(cachedMessages) as UIMessage[]));
            }
          } catch (err) {
            console.error('Error loading cached messages:', err);
          }
          
          const freshId = createSessionId();
          setActiveChatId(freshId);
          setSessions([]);
        }
      } catch (error) {
        console.error('Error loading chats:', error);
        const freshId = createSessionId();
        setActiveChatId(freshId);
        setMessages([]);
      } finally {
        hasLoadedCacheRef.current = true;
      }
    };

    loadChats();
  }, [isLoaded, user?.id, setMessages]);

  // Save chat (to Supabase if logged in, or localStorage if not)
  useEffect(() => {
    if (!hasLoadedCacheRef.current || !activeChatId) return;

    const chatId = activeChatId;
    const title = buildSessionTitle(messages);

    const performSave = async () => {
      try {
        if (user?.id) {
          // Save to Supabase if logged in
          await saveChat(user.id, chatId, title, messages);
          
          // Update local sessions state
          setSessions((prev) => {
            const existingIndex = prev.findIndex((s) => s.id === chatId);
            const now = new Date().toISOString();
            
            const nextSession: StoredChatSession = {
              id: chatId,
              title,
              updatedAt: now,
              messages,
            };

            if (existingIndex >= 0) {
              return prev.map((s, i) => i === existingIndex ? nextSession : s);
            } else {
              return [nextSession, ...prev];
            }
          });
        } else {
          // Save to localStorage if not logged in (guest mode)
          localStorage.setItem('insightmd_guest_messages', JSON.stringify(messages));
        }
      } catch (error) {
        console.error('Error saving chat:', error);
      }
    };

    const debounceTimer = setTimeout(performSave, 1000);
    return () => clearTimeout(debounceTimer);
  }, [messages, activeChatId, user?.id]);

  const handleSend = async (text: string, files?: FileList) => {
    if (!text && !files) return;

    if (!activeChatId) {
      const newId = createSessionId();
      setActiveChatId(newId);
    }

    if (inputMode === 'speech-to-text' && text && (!files || files.length === 0)) {
      const userMessage: UIMessage = {
        id: `user-dictation-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [{ type: 'text', text }],
      };
      setMessages((prev) => [...prev, userMessage]);
      appendAssistantStatusMessage('Converting speech transcript into structured EMR entry and exporting...');
      setLastSoapText(text);
      triggerAutoExport(text, true, { forceGeneration: true, sourceType: 'dictation' });
      return;
    }

    // Compress images before sending to prevent "Request body too large" errors
    let processedFiles: FileList | undefined = files;
    if (files && files.length > 0) {
      try {
        const compressedFiles = await compressImages(files);
        processedFiles = createFileList(compressedFiles);
      } catch (err) {
        console.error('Image compression failed, using originals:', err);
        processedFiles = files;
      }
    }

    // Display full SOAP in chat without exporting.
    if (text && isSoapChatDisplayRequest(text) && (!processedFiles || processedFiles.length === 0)) {
      const userMessage: UIMessage = {
        id: `user-direct-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [{ type: 'text', text }],
      };
      setMessages((prev) => [...prev, userMessage]);

      const soapToDisplay =
        lastExportedSoapNote || (looksLikeSoapPayload(lastSoapText) ? lastSoapText : '');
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

    // Deterministic export path for explicit EMR push commands.
    if (text && isSoapExportRequest(text) && (!processedFiles || processedFiles.length === 0)) {
      const exportSourceText =
        looksLikeSoapPayload(text) ||
        isSoapGenerationRequest(text) ||
        hasPatientDataForGeneration(text)
          ? text
          : lastSoapText;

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

      // Show immediate feedback - AI extraction can take 15-30 s.
      appendAssistantStatusMessage('Generating SOAP note and exporting to EMR...');
      setLastSoapText(exportSourceText);
      triggerAutoExport(exportSourceText, true);
      return;
    }

    // Auto-export raw SOAP payloads sent directly in chat.
    // Return early so the AI doesn't also analyze the note (which causes double exports
    // and unnecessary medical commentary).
    if (text && looksLikeSoapPayload(text) && !isSoapGenerationRequest(text) && (!processedFiles || processedFiles.length === 0)) {
      const userMessage: UIMessage = {
        id: `user-direct-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [{ type: 'text', text }],
      };
      setMessages((prev) => [...prev, userMessage]);
      appendAssistantStatusMessage('SOAP note detected. Exporting to EMR...');
      setLastSoapText(text);
      triggerAutoExport(text, true);
      return;
    }

    sendMessage({ text, files: processedFiles });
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
            'Featherless model quota is currently exhausted, so live AI generation is temporarily unavailable. I can still help with a safe fallback: share age, key symptoms, duration, severity (1-10), medications, allergies, and red flags (chest pain, shortness of breath, confusion, severe bleeding). I will provide structured triage guidance while quota is restored.',
        },
      ],
    };

    setMessages((prev) => {
      const alreadyAdded = prev.some((message) => message.id === fallback.id);
      return alreadyAdded ? prev : [...prev, fallback];
    });

    lastHandledErrorRef.current = error.message;
  }, [error, setMessages]);

  // Auto-export SOAP when LLM generates one from patient data
  useEffect(() => {
    if (isLoading || messages.length === 0 || !lastSoapText) return;

    // Check if last message is assistant message with SOAP content
    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role !== 'assistant' || !lastMessage.id) return;

    // Skip if we've already processed this message
    if (processedMessageIdsRef.current.has(lastMessage.id)) return;

    const soapText = lastMessage.parts
      .filter((part) => part.type === 'text')
      .map((part) => (part.type === 'text' ? part.text : ''))
      .join('\n');

    // Only export if:
    // 1. The message contains substantial text (not just a status message)
    // 2. It looks like a SOAP note
    // 3. We haven't already exported this exact message
    if (soapText.length > 100 && looksLikeSoapPayload(soapText) && soapText !== lastExportedSoapNote) {
      processedMessageIdsRef.current.add(lastMessage.id);
      setLastSoapText(soapText);
      appendAssistantStatusMessage('SOAP note generated. Automatically exporting to EMR...');
      triggerAutoExport(soapText, false);
    }
  }, [messages, isLoading, lastSoapText, lastExportedSoapNote, appendAssistantStatusMessage, triggerAutoExport]);

  // Always render the main container to avoid hydration mismatches; show loading
  // indicator inside when necessary.

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {newChatModePickerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={() => setNewChatModePickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold text-popover-foreground">Start New Consultation</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choose a mode for the new chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewChatModePickerOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                title="Close"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startNewConsultation('triage')}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-3 text-left hover:border-primary/40 hover:bg-accent/40 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Activity size={15} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Symptom Triage</p>
                  <p className="text-[11px] text-muted-foreground">Clinical triage and differential support</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => startNewConsultation('speech-to-text')}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-3 text-left hover:border-primary/40 hover:bg-accent/40 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Mic size={15} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Speech to Text</p>
                  <p className="text-[11px] text-muted-foreground">Dictation to structured EMR export</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile sidebar drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-300 ease-in-out lg:hidden mobile-sidebar ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full premium-sidebar">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <button
              type="button"
              onClick={() => openNewChatModePicker(true)}
              disabled={isLoading}
              className="flex items-center gap-2 rounded-lg px-1 py-1 text-left hover:bg-accent/40 transition-colors disabled:opacity-50"
              title="Start a new consultation"
            >
              <div className="w-8 h-8 rounded-lg icon-bg-purple flex items-center justify-center">
                <Home size={16} className="text-purple-400" />
              </div>
              <div>
                <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">InsightMD</p>
                <p className="text-[10px] text-muted-foreground leading-none mt-0.5">Clinical Assistant</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="px-3 py-4">
            <button
              type="button"
              onClick={() => setInputMode('triage')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border-l-2 transition-colors ${
                inputMode === 'triage'
                  ? 'bg-primary/10 border-primary text-sidebar-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-accent/40'
              }`}
            >
              <Activity size={15} className={inputMode === 'triage' ? 'text-primary' : 'text-muted-foreground'} />
              <span className="text-sm font-medium">Symptom Triage</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('speech-to-text')}
              className={`mt-2 w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border-l-2 transition-colors ${
                inputMode === 'speech-to-text'
                  ? 'bg-primary/10 border-primary text-sidebar-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-accent/40'
              }`}
            >
              <Mic size={15} className={inputMode === 'speech-to-text' ? 'text-primary' : 'text-muted-foreground'} />
              <span className="text-sm font-medium">Speech to Text Engine</span>
            </button>
          </div>

          <div className="sidebar-glow-separator" />
          
          <div className="px-3 pb-3 pt-3 flex-1 min-h-0 overflow-hidden">
            <div className="flex items-center gap-1.5 px-1.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Clock3 size={12} />
              <span>Recent Chats</span>
            </div>
            <div className="space-y-1.5 h-full overflow-y-auto pr-1 pb-16">
              {sortedSessions.slice(0, 20).map((session) => {
                const isActive = activeChatId === session.id;
                return (
                  <div
                    key={session.id}
                    className={isActive ? 'chat-session-active' : 'chat-session'}
                  >
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        switchToChat(session.id);
                        setMobileSidebarOpen(false);
                      }}
                      className="w-full text-left px-3 pt-2.5 pb-1"
                      title={session.title}
                    >
                      <p className="text-sm font-medium truncate">{session.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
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
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-border text-muted-foreground hover:border-red-500/40 hover:text-red-400 transition-colors disabled:opacity-50"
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
                <p className="text-[11px] text-muted-foreground px-2 py-1">No saved chats yet</p>
              )}
            </div>
          </div>

          <div className="px-4 py-3 border-t border-border mt-auto">
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              For clinical decision support only. Not a substitute for physician judgment.
            </p>
          </div>
        </div>
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-72 shrink-0 premium-sidebar">
        <button
          type="button"
          onClick={() => openNewChatModePicker()}
          disabled={isLoading}
          className="w-full flex items-center gap-2.5 px-5 py-4 border-b border-border text-left hover:bg-accent/30 transition-colors disabled:opacity-50"
          title="Start a new consultation"
        >
          <div className="w-8 h-8 rounded-lg icon-bg-purple flex items-center justify-center">
            <Home size={16} className="text-purple-400" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-sidebar-foreground">InsightMD</p>
            <p className="text-[10px] text-muted-foreground leading-none mt-0.5">Clinical Assistant</p>
          </div>
        </button>

        <div className="px-3 py-4">
          <button
            type="button"
            onClick={() => setInputMode('triage')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border-l-2 transition-colors ${
              inputMode === 'triage'
                ? 'bg-primary/10 border-primary text-sidebar-foreground'
                : 'border-transparent text-muted-foreground hover:bg-accent/40'
            }`}
          >
            <Activity size={15} className={inputMode === 'triage' ? 'text-primary' : 'text-muted-foreground'} />
            <span className="text-sm font-medium">Symptom Triage</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('speech-to-text')}
            className={`mt-2 w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border-l-2 transition-colors ${
              inputMode === 'speech-to-text'
                ? 'bg-primary/10 border-primary text-sidebar-foreground'
                : 'border-transparent text-muted-foreground hover:bg-accent/40'
            }`}
          >
            <Mic size={15} className={inputMode === 'speech-to-text' ? 'text-primary' : 'text-muted-foreground'} />
            <span className="text-sm font-medium">Speech to Text Engine</span>
          </button>
        </div>

        <div className="sidebar-glow-separator" />
        <div className="px-3 pb-3 pt-3 flex-1 min-h-0">
          <div className="flex items-center gap-1.5 px-1.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Clock3 size={12} />
            <span>Recent Chats</span>
          </div>
          <div className="space-y-1.5 h-full overflow-y-auto pr-1 pb-2">
            {sortedSessions.slice(0, 20).map((session) => {
              const isActive = activeChatId === session.id;
              return (
                <div
                  key={session.id}
                  className={isActive ? 'chat-session-active' : 'chat-session'}
                >
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchToChat(session.id)}
                    className="w-full text-left px-3 pt-2.5 pb-1"
                    title={session.title}
                  >
                    <p className="text-sm font-medium truncate">{session.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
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
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-border text-muted-foreground hover:border-red-500/40 hover:text-red-400 transition-colors disabled:opacity-50"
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
              <p className="text-[11px] text-muted-foreground px-2 py-1">No saved chats yet</p>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-border">
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            For clinical decision support only. Not a substitute for physician judgment.
          </p>
        </div>
      </aside>

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <header className="premium-header mobile-header">
          <div className="flex items-center gap-2">
            {/* Mobile hamburger menu */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="flex lg:hidden items-center justify-center w-8 h-8 rounded-lg border border-border bg-card hover:bg-accent transition-colors"
              title="Open menu"
            >
              <Menu size={16} className="text-foreground" />
            </button>
            
            {/* Mobile logo */}
            <button
              type="button"
              onClick={() => openNewChatModePicker()}
              disabled={isLoading}
              className="flex lg:hidden items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-accent/40 transition-colors disabled:opacity-50"
              title="Start a new consultation"
            >
              <div className="w-7 h-7 rounded-lg icon-bg-purple flex items-center justify-center">
                <Home size={14} className="text-purple-400" />
              </div>
              <span className="text-sm font-semibold text-foreground hidden sm:inline">InsightMD</span>
            </button>

            <div className="hidden lg:flex items-center gap-2 text-sm text-muted-foreground">
              <span className="text-foreground font-medium">
                {inputMode === 'triage' ? 'Symptom Triage' : 'Speech to Text Engine'}
              </span>
              <ChevronRight size={14} className="text-muted-foreground" />
              <span>New Consultation</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {hasSoapContext && (
              <button
                type="button"
                onClick={handleManualEmrExport}
                disabled={isManualEmrExporting || !lastSoapText}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-foreground hover:bg-accent/40 transition-colors disabled:opacity-50"
                title={lastSoapText ? 'Export latest SOAP to EMR' : 'SOAP context detected; generate or provide a SOAP note to export'}
              >
                {isManualEmrExporting ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Send size={13} />
                )}
                Export Last SOAP
              </button>
            )}
            {mounted && (
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                className="w-8 h-8 rounded-lg border border-border bg-card flex items-center justify-center hover:bg-accent transition-colors"
                title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {resolvedTheme === 'dark' ? (
                  <Sun size={14} className="text-muted-foreground" />
                ) : (
                  <Moon size={14} className="text-muted-foreground" />
                )}
              </button>
            )}
            
            {mounted && isLoaded ? (
              user ? (
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((o) => !o)}
                    className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white text-xs font-semibold hover:bg-purple-500 transition-colors select-none"
                    title="Account"
                  >
                    {(user.emailAddresses?.[0]?.emailAddress?.[0] ?? '?').toUpperCase()}
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-border bg-popover shadow-xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-border bg-popover">
                        <p className="text-xs font-medium text-popover-foreground truncate">{user.emailAddresses?.[0]?.emailAddress}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">Logged in</p>
                      </div>
                      <div className="p-1.5">
                        <Link
                          href="/settings/emr"
                          onClick={() => setUserMenuOpen(false)}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-foreground hover:bg-accent transition-colors"
                        >
                          <Settings size={13} />
                          EMR Settings
                        </Link>
                        <SignOutButton redirectUrl="/">
                          <button
                            type="button"
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <LogOut size={13} />
                            Sign out
                          </button>
                        </SignOutButton>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-purple-600 text-white hover:bg-purple-500 transition-colors"
                  >
                    Sign In
                  </button>
                </SignInButton>
              )
            ) : (
              <div className="h-8 w-16" aria-hidden="true" />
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
            <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
              {/* Hero - simplified on mobile */}
              <div className="text-center space-y-3">
                <div className="flex items-center justify-center gap-2.5">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl icon-bg-purple flex items-center justify-center">
                    {inputMode === 'triage' ? (
                      <Stethoscope size={18} className="text-purple-400" />
                    ) : (
                      <Mic size={18} className="text-purple-400" />
                    )}
                  </div>
                  <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
                    {inputMode === 'triage' ? 'Clinical Triage' : 'Speech to Text Engine'}
                  </h1>
                </div>
                <p className="hidden sm:block text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                  {inputMode === 'triage'
                    ? 'Describe symptoms, attach images, or ask about medications for differential diagnoses and triage guidance.'
                    : 'Voice-only mode for clinician dictation or patient interviews. Dictation is converted into structured EMR entries and mapped to export-ready records.'}
                </p>
              </div>

              {inputMode === 'triage' ? (
                <>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center">
                      <span className="caps-label bg-background px-3 rounded text-[10px]">
                        Try an example
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {suggestions.map(({ icon: Icon, label, text }: Suggestion, index: number) => (
                      <button
                        key={label}
                        onClick={() => handleSend(text)}
                        className={`flex items-center gap-3 p-3 rounded-xl bg-card border border-border hover:border-primary/40 hover:bg-accent/50 text-left transition-all group active:scale-[0.98] ${index >= 2 ? 'hidden sm:flex' : ''}`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                          <Icon size={15} className="text-primary" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                            {label}
                          </p>
                          <p className="text-xs text-foreground/70 leading-snug line-clamp-1 mt-0.5">{text}</p>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="sm:hidden text-center">
                    <button
                      type="button"
                      onClick={() => setSuggestions(pickRandom(SUGGESTION_POOL, 4))}
                      className="text-xs text-primary hover:underline"
                    >
                      Show more examples
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-border bg-card/50 px-4 py-5 text-sm text-muted-foreground leading-relaxed text-center space-y-1.5">
                  <p className="font-medium text-foreground/90">Speech-to-Text capacities</p>
                  <p className="sm:hidden">- Dictation/interviews -&gt; structured EMR entries.</p>
                  <p className="hidden sm:block">- Convert clinician dictation or patient interviews into structured EMR entries.</p>
                  <p className="sm:hidden">- Summarize key vitals, symptoms, diagnoses.</p>
                  <p className="hidden sm:block">- AI-powered summarization of key vitals, symptoms, and diagnoses.</p>
                  <p className="sm:hidden">- ICD mapping + treatment suggestions.</p>
                  <p className="hidden sm:block">- ICD code mapping with suggested treatment planning.</p>
                  <p className="sm:hidden">- Patient-friendly recovery instructions.</p>
                  <p className="hidden sm:block">- Patient-friendly summary generation for clear instructions.</p>
                  <p className="sm:hidden">- Export-ready integration for existing EMRs.</p>
                  <p className="hidden sm:block">- Integration with existing EMRs through export-ready payloads.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <MessageList messages={messages} isLoading={isLoading} />
        )}

        <ChatInput onSend={handleSend} onStop={stop} isLoading={isLoading} mode={inputMode} />
      </div>
    </div>
  );
}


