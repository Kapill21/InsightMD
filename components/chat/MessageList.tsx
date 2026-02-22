'use client';

import { UIMessage, DynamicToolUIPart } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { MessageBubble } from './MessageBubble';
import { TriageBadge } from './TriageBadge';
import { DrugInteractionCard } from './DrugInteractionCard';
import { TriageAssessment, DrugInteractionResult, DrugInfo, ClinicalTags } from '@/types/chat';
import { EMREntry } from '@/types/emr';
import { EMRPanel } from '@/components/emr/EMRPanel';
import { ClinicalTagsCard } from './ClinicalTagsCard';
import { Stethoscope, Loader2 } from 'lucide-react';
import { buildExportPayloadFromEntry, hasMeaningfulSoap } from '@/lib/emr/export-payload';

const THINKING_LABELS = [
  'Analyzing symptoms…',
  'Reviewing clinical data…',
  'Generating assessment…',
  'Checking differentials…',
  'Consulting guidelines…',
  'Evaluating red flags…',
];

function ThinkingIndicator() {
  const [labelIndex, setLabelIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const cycle = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setLabelIndex((i) => (i + 1) % THINKING_LABELS.length);
        setVisible(true);
      }, 300);
    }, 2200);
    return () => clearInterval(cycle);
  }, []);

  return (
    <div className="flex gap-3 items-start">
      <div className="w-8 h-8 rounded-lg icon-bg-purple flex items-center justify-center shrink-0 mt-0.5 shadow-sm relative">
        <Stethoscope size={14} className="text-purple-400" />
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-purple-500 border-2 border-background animate-pulse" />
      </div>

      <div className="message-assistant rounded-tl-sm px-4 py-3 shadow-sm flex items-center gap-3 max-w-[80%]">
        {/* Animated dots */}
        <div className="flex items-center gap-1 shrink-0">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-purple-400/70 animate-bounce"
              style={{ animationDelay: `${i * 0.15}s`, animationDuration: '0.9s' }}
            />
          ))}
        </div>
        {/* Cycling status text */}
        <span
          className="text-xs text-muted-foreground transition-opacity duration-300"
          style={{ opacity: visible ? 1 : 0 }}
        >
          {THINKING_LABELS[labelIndex]}
        </span>
      </div>
    </div>
  );
}

interface MessageListProps {
  messages: UIMessage[];
  isLoading: boolean;
}

function findToolOutput(message: UIMessage, toolName: string): unknown | undefined {
  for (const part of message.parts) {
    const maybeDynamic = part as Partial<DynamicToolUIPart> & { output?: unknown; input?: unknown };

    if (
      maybeDynamic.type === 'dynamic-tool' &&
      maybeDynamic.toolName === toolName &&
      maybeDynamic.state === 'output-available'
    ) {
      return (maybeDynamic as Extract<DynamicToolUIPart, { state: 'output-available' }>).output;
    }

    // Fallback for provider/runtime variants that store tool result with different part typing.
    if (
      maybeDynamic.toolName === toolName &&
      maybeDynamic.output &&
      (maybeDynamic.state === 'output-available' || maybeDynamic.state === undefined)
    ) {
      return maybeDynamic.output;
    }
  }
  return undefined;
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(messages.length);
  const exportedMessageIdsRef = useRef<Set<string>>(new Set());
  const pendingExportsRef = useRef<Map<string, number>>(new Map());
  const [exporting, setExporting] = useState<Set<string>>(new Set());

  const lastMessage = messages[messages.length - 1];
  const lastAssistantHasText =
    lastMessage?.role === 'assistant' &&
    lastMessage.parts.some((p) => p.type === 'text' && (p as { type: 'text'; text: string }).text.trim().length > 0);
  // Show the thinking indicator only while loading AND before the model starts streaming text.
  // Once the streaming bubble appears, hide it — showing both at once creates a double indicator.
  const shouldShowTypingIndicator = isLoading && !lastAssistantHasText;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const prevCount = prevMessageCountRef.current;
    const newCount = messages.length;
    prevMessageCountRef.current = newCount;

    // User just sent a message — always jump to bottom
    if (newCount > prevCount && messages[newCount - 1]?.role === 'user') {
      el.scrollTop = el.scrollHeight;
      return;
    }

    // Read DOM directly — only scroll if already within 150px of bottom
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 150) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    for (const message of messages) {
      if (message.role !== 'assistant') continue;
      if (!message.id) continue;
      if (exportedMessageIdsRef.current.has(message.id)) continue;
      if (pendingExportsRef.current.has(message.id)) continue;

      const emrOutput = findToolOutput(message, 'extract_emr') as EMREntry | undefined;
      if (!emrOutput || !hasMeaningfulSoap(emrOutput)) continue;

      const timer = window.setTimeout(async () => {
        pendingExportsRef.current.delete(message.id);
        // Mark as exporting
        setExporting((prev) => {
          const next = new Set(prev);
          next.add(message.id);
          return next;
        });

        try {
          const response = await fetch('/api/emr/export', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(buildExportPayloadFromEntry(emrOutput)),
          });

          const data = (await response.json()) as { ok?: boolean };
          if (response.ok && data.ok) {
            exportedMessageIdsRef.current.add(message.id);
          }
        } catch {
          // Keep manual export path available even when auto export fails.
        } finally {
          // Mark as done exporting
          setExporting((prev) => {
            const next = new Set(prev);
            next.delete(message.id);
            return next;
          });
        }
      }, 1200);

      pendingExportsRef.current.set(message.id, timer);
    }
  }, [messages]);

  useEffect(() => {
    const pendingExports = pendingExportsRef.current;
    return () => {
      for (const timeoutId of pendingExports.values()) {
        window.clearTimeout(timeoutId);
      }
      pendingExports.clear();
    };
  }, []);

  // Deduplicate by ID — when setMessages is called externally alongside the AI SDK's
  // internal streaming state, the same message ID can appear twice in the array.
  const dedupedMessages = messages.filter(
    (msg, index, arr) => arr.findIndex((m) => m.id === msg.id) === index,
  );

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 overflow-y-auto"
    >
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {dedupedMessages.map((message) => {
          const triageOutput = findToolOutput(message, 'set_triage_level') as
            | TriageAssessment
            | undefined;
          const drugOutput = findToolOutput(message, 'check_drug_interactions') as
            | DrugInteractionResult
            | undefined;
          const drugInfoOutput = findToolOutput(message, 'get_drug_info') as DrugInfo | undefined;
          const emrOutput = findToolOutput(message, 'extract_emr') as EMREntry | undefined;
          const clinicalTagsOutput = findToolOutput(message, 'generate_clinical_tags') as ClinicalTags | undefined;

          return (
            <div key={message.id} className="space-y-2">
              <MessageBubble message={message} />

              {/* Triage badge rendered below the assistant message */}
              {triageOutput && (
                <div className="ml-11">
                  <TriageBadge
                    level={triageOutput.level}
                    reasoning={triageOutput.reasoning}
                    timeframe={triageOutput.timeframe}
                    primaryConcern={triageOutput.primaryConcern}
                  />
                </div>
              )}

              {/* Drug interaction card */}
              {drugOutput && (
                <div className="ml-11">
                  <DrugInteractionCard result={drugOutput} />
                </div>
              )}

              {/* Clinical tags + medication recommendations */}
              {clinicalTagsOutput && (
                <div className="ml-11">
                  <ClinicalTagsCard tags={clinicalTagsOutput} />
                </div>
              )}

              {/* EMR panel */}
              {emrOutput && (
                <div className="ml-11 space-y-2">
                  <EMRPanel entry={emrOutput} />
                  {exporting.has(message.id) && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-lg px-3 py-2 bg-muted/30">
                      <Loader2 size={14} className="animate-spin text-primary" />
                      <span>Sending EMR to your connected system...</span>
                    </div>
                  )}
                </div>
              )}

              {/* Drug info card (simple text, shown inline) */}
              {drugInfoOutput?.found && (
                <div className="ml-11 rounded-xl border bg-card shadow-sm overflow-hidden">
                  <div className="h-0.5 w-full bg-primary/40" />
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{drugInfoOutput.brandName}</p>
                      {drugInfoOutput.manufacturer && (
                        <span className="text-[10px] text-muted-foreground border border-border rounded px-1.5 py-0.5 bg-muted">{drugInfoOutput.manufacturer}</span>
                      )}
                    </div>
                    {drugInfoOutput.genericName && drugInfoOutput.genericName !== drugInfoOutput.brandName && (
                      <p className="text-xs text-muted-foreground">Generic: <span className="font-medium">{drugInfoOutput.genericName}</span></p>
                    )}
                    {drugInfoOutput.purpose && (
                      <p className="text-xs text-muted-foreground leading-relaxed border-t border-border/50 pt-1.5 mt-1">{drugInfoOutput.purpose}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Thinking indicator */}
        {shouldShowTypingIndicator && <ThinkingIndicator />}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
