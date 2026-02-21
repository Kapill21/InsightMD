'use client';

import { UIMessage, DynamicToolUIPart } from 'ai';
import { useEffect, useRef } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { MessageBubble } from './MessageBubble';
import { TriageBadge } from './TriageBadge';
import { DrugInteractionCard } from './DrugInteractionCard';
import { TriageAssessment, DrugInteractionResult, DrugInfo } from '@/types/chat';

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
  const shouldShowTypingIndicator =
    isLoading && (messages.length === 0 || messages[messages.length - 1]?.role === 'user');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <ScrollArea className="flex-1 min-h-0">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {messages.map((message) => {
          const triageOutput = findToolOutput(message, 'set_triage_level') as
            | TriageAssessment
            | undefined;
          const drugOutput = findToolOutput(message, 'check_drug_interactions') as
            | DrugInteractionResult
            | undefined;
          const drugInfoOutput = findToolOutput(message, 'get_drug_info') as DrugInfo | undefined;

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

        {/* Loading indicator */}
        {shouldShowTypingIndicator && (
          <div className="flex gap-3 items-start">
            <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
              <span className="text-primary text-[10px] font-bold tracking-tight">MD</span>
            </div>
            <div className="space-y-2 flex-1 max-w-[80%] pt-1">
              <Skeleton className="h-3.5 w-3/4 rounded-md" />
              <Skeleton className="h-3.5 w-1/2 rounded-md" />
              <Skeleton className="h-3.5 w-2/3 rounded-md" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );
}
