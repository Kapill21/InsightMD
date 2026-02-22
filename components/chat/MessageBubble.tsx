'use client';

import { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { ExternalLink, FileText, Stethoscope, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useUser } from '@clerk/nextjs';

interface MessageBubbleProps {
  message: UIMessage;
}

const TOOL_NAMES_PATTERN =
  'check_drug_interactions|get_drug_info|set_triage_level|generate_clinical_tags|extract_emr';

// Matches any of: <tool_call>...</tool_call>, <tool_code>...</tool_code>, [TOOL_CALL]...[/TOOL_CALL]
const BLOCK_TAG_RE = /<tool_(?:call|code)>[\s\S]*?<\/tool_(?:call|code)>|\[TOOL_CALLS?\][\s\S]*?\[\/TOOL_CALLS?\]/gi;
// Matches the start of a tool invocation: toolname( - used to find the cut point
const TOOL_INVOCATION_RE = new RegExp(`\\b(?:${TOOL_NAMES_PATTERN})\\s*\\(`, 'i');
// Matches leaked JSON tool call payloads, e.g. {"tool_name":"extract_emr","input":...}
// This pattern works across multiple lines - looks for { with "tool_name" and captures until matching }
const TOOL_JSON_PAYLOAD_RE = /\{\s*"tool_name"\s*:\s*"[^"]*"[\s\S]*?\n\s*\}/g;
// Matches leaked tool payload shape used by some providers, e.g. {"tool":"extract_emr","patient_data":...}
const TOOL_JSON_PROVIDER_PAYLOAD_RE = /\{\s*"tool"\s*:\s*"[^"]*"[\s\S]*?\n\s*\}/g;
// Cut early for partial streamed payloads before closing braces arrive.
const TOOL_JSON_START_RE = /\{\s*"tool"\s*:\s*"[^"]*"|(?<!\w)"tool"\s*:\s*"(?:extract_emr|set_triage_level|generate_clinical_tags|check_drug_interactions|get_drug_info)"/i;
const TOOL_STATUS_LINE_RE = /^\s*The\s+extract_emr\s+tool\s+has\s+processed[\s\S]*$/gim;

function removeJsonToolPayloads(text: string): string {
  // Remove JSON payloads like {"tool_name": "...", "input": ...}
  // This handles both single-line and multi-line JSON
  let result = text;
  
  // First, try the multi-line pattern
  result = result.replace(TOOL_JSON_PAYLOAD_RE, '');
  result = result.replace(TOOL_JSON_PROVIDER_PAYLOAD_RE, '');
  
  // Also remove any remaining single-line JSON tool calls
  result = result.replace(/\{\s*"tool_name"\s*:\s*"[^"]*"[^}]*\}/g, '');
  result = result.replace(/\{\s*"tool"\s*:\s*"[^"]*"[^}]*\}/g, '');

  // Handle partial streamed payloads by cutting from the first tool-json start marker.
  const partialPayloadStart = result.search(TOOL_JSON_START_RE);
  if (partialPayloadStart !== -1) {
    result = result.slice(0, partialPayloadStart);
  }
  
  // Clean up extra whitespace/newlines left behind
  result = result.replace(/\n\s*\n/g, '\n\n');
  
  return result;
}

function sanitizeAssistantText(text: string): string {
  // 1. Strip XML/bracket-style tool call blocks and fenced code blocks
  let result = text.replace(BLOCK_TAG_RE, '').replace(/```[\s\S]*?```/g, '');

  // 2. Cut at the first tool invocation.
  const cutIdx = result.search(TOOL_INVOCATION_RE);
  if (cutIdx !== -1) {
    result = result.slice(0, cutIdx);
  }

  // 3. Remove any leaked JSON tool payloads (multi-line safe)
  result = removeJsonToolPayloads(result);

  return result
    .replace(TOOL_STATUS_LINE_RE, '')
    .replace(/\s*\[R\d+\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const { user } = useUser();
  const userLabel = user?.username ?? 'Patient / Clinician';

  const textParts = message.parts.filter((p) => p.type === 'text');
  const fileParts = message.parts.filter((p) => p.type === 'file');

  const cleanedAssistantTexts = isUser
    ? []
    : textParts
        .map((part) => (part.type === 'text' ? sanitizeAssistantText(part.text) : ''))
        .filter((text) => text.length > 0);

  const hasExtractedEmrToolOutput = message.parts.some((part) => {
    const maybeToolPart = part as {
      type?: string;
      toolName?: string;
      state?: string;
      output?: unknown;
    };

    return (
      maybeToolPart.type === 'dynamic-tool' &&
      maybeToolPart.toolName === 'extract_emr' &&
      (maybeToolPart.state === 'output-available' || maybeToolPart.output !== undefined)
    );
  });

  if (textParts.length === 0 && fileParts.length === 0) return null;

  return (
    <div className={cn('flex gap-3 items-start', isUser && 'flex-row-reverse')}>
      <div
        className={cn(
          'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 shadow-sm',
          isUser
            ? 'bg-purple-600 text-white'
            : 'icon-bg-purple',
        )}
      >
        {isUser ? <User size={14} className="text-white" /> : <Stethoscope size={14} className="text-purple-400" />}
      </div>

      <div className={cn('max-w-[80%] space-y-2', isUser && 'items-end flex flex-col')}>
        <p
          className={cn(
            'text-[10px] font-semibold uppercase tracking-wider mb-1',
            isUser ? 'text-right text-muted-foreground' : 'text-muted-foreground',
          )}
        >
          {isUser ? userLabel : 'InsightMD'}
        </p>

        {fileParts.map((part, i) => {
          if (part.type !== 'file') return null;
          const filePart = part as {
            type: 'file';
            mediaType: string;
            url: string;
            filename?: string;
          };
          const isImage = filePart.mediaType?.startsWith('image/');

          if (!isImage) {
            const fallbackName = filePart.url.split('/').pop() ?? 'Attachment';
            return (
              <a
                key={i}
                href={filePart.url}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'w-full max-w-xs rounded-xl border shadow-sm px-3 py-2.5 flex items-center justify-between gap-2',
                  isUser
                    ? 'bg-primary/15 border-primary/30 text-foreground'
                    : 'bg-card/80 backdrop-blur-sm border-border text-foreground',
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileText size={14} className="shrink-0" />
                  <span className="text-xs font-medium truncate" title={filePart.filename ?? fallbackName}>
                    {filePart.filename ?? fallbackName}
                  </span>
                </span>
                <ExternalLink size={13} className="shrink-0 opacity-70" />
              </a>
            );
          }

          return (
            <div key={i} className="rounded-xl overflow-hidden max-w-xs border border-border shadow-sm">
              <img src={filePart.url} alt="Clinical image" className="w-full h-auto object-cover max-h-64" />
            </div>
          );
        })}

        {textParts.map((part, i) => {
          if (part.type !== 'text') return null;
          const text = isUser ? part.text : sanitizeAssistantText(part.text);
          if (!text) return null;
          return (
            <div
              key={i}
              className={cn(
                'rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm',
                isUser
                  ? 'message-user rounded-tr-sm'
                  : 'message-assistant rounded-tl-sm',
              )}
            >
              {isUser ? (
                text
              ) : (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-1">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-1">{children}</ol>,
                    li: ({ children }) => <li>{children}</li>,
                    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                    a: ({ href, children }) => (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2"
                      >
                        {children}
                      </a>
                    ),
                  }}
                >
                  {text}
                </ReactMarkdown>
              )}
            </div>
          );
        })}

        {!isUser && cleanedAssistantTexts.length === 0 && hasExtractedEmrToolOutput && (
          <div className="rounded-xl px-4 py-3 text-sm leading-relaxed shadow-sm bg-card border border-border text-foreground rounded-tl-sm">
            Structured EMR extracted.
          </div>
        )}
      </div>
    </div>
  );
}
