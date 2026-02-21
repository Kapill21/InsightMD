'use client';

import { UIMessage, DynamicToolUIPart } from 'ai';
import { useEffect, useRef } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { MessageBubble } from './MessageBubble';
import { TriageBadge } from './TriageBadge';
import { DrugInteractionCard } from './DrugInteractionCard';
import { ICDCodeCard } from './ICDCodeCard';
import { ClinicalSummaryCard } from './ClinicalSummaryCard';
import { TriageAssessment, DrugInteractionResult, DrugInfo, ICDMappingResult, SummaryResult } from '@/types/chat';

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <ScrollArea className="flex-1">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {messages.map((message) => {
          const triageOutput = findToolOutput(message, 'set_triage_level') as
            | TriageAssessment
            | undefined;
          const drugOutput = findToolOutput(message, 'check_drug_interactions') as
            | DrugInteractionResult
            | undefined;
          const drugInfoOutput = findToolOutput(message, 'get_drug_info') as DrugInfo | undefined;
          const icdOutput = findToolOutput(message, 'map_icd_codes') as
            | ICDMappingResult
            | undefined;
          const summaryOutput = findToolOutput(message, 'generate_clinical_summary') as
            | SummaryResult
            | undefined;

          return (
            <div key={message.id} className="space-y-2">
              <MessageBubble message={message} />

              {/* Clinical Summary Card (rendered first for prominence) */}
              {summaryOutput?.generated && summaryOutput.summary && (
                <div className="ml-11">
                  <ClinicalSummaryCard summary={summaryOutput.summary} />
                </div>
              )}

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

              {/* ICD Code Card */}
              {icdOutput && (
                <div className="ml-11">
                  <ICDCodeCard result={icdOutput} />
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
                <div className="ml-11 rounded-xl border bg-card p-4 text-sm space-y-1">
                  <p className="font-semibold">{drugInfoOutput.brandName}</p>
                  {drugInfoOutput.genericName && drugInfoOutput.genericName !== drugInfoOutput.brandName && (
                    <p className="text-muted-foreground text-xs">Generic: {drugInfoOutput.genericName}</p>
                  )}
                  {drugInfoOutput.purpose && (
                    <p className="text-xs text-muted-foreground mt-1">{drugInfoOutput.purpose}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex gap-3 items-start">
            <div className="w-8 h-8 rounded-full bg-secondary border border-border flex items-center justify-center shrink-0 mt-0.5">
              <span className="text-xs">AI</span>
            </div>
            <div className="space-y-2 flex-1 max-w-[80%]">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );
}
