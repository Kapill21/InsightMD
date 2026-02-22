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
import { Stethoscope } from 'lucide-react';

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
      <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 mt-0.5 shadow-sm relative">
        <Stethoscope size={14} className="text-primary" />
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-background animate-pulse" />
      </div>

      <div className="bg-card border border-border rounded-xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center gap-3 max-w-[80%]">
        {/* Animated dots */}
        <div className="flex items-center gap-1 shrink-0">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-primary/70 animate-bounce"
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
    if (part.type === 'dynamic-tool') {
      const dynamicPart = part as DynamicToolUIPart;
      if (dynamicPart.toolName === toolName && dynamicPart.state === 'output-available') {
        return (dynamicPart as Extract<DynamicToolUIPart, { state: 'output-available' }>).output;
      }
    }
  }
  return undefined;
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(messages.length);

  const lastMessage = messages[messages.length - 1];
  const lastAssistantHasText =
    lastMessage?.role === 'assistant' &&
    lastMessage.parts.some((p) => p.type === 'text' && (p as { type: 'text'; text: string }).text.trim().length > 0);
  const shouldShowTypingIndicator =
    isLoading && (!lastAssistantHasText || lastMessage?.role === 'user' || messages.length === 0);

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

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 overflow-y-auto"
    >
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {messages.map((message) => {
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
                <div className="ml-11">
                  <EMRPanel entry={emrOutput} />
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
