'use client';

import { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { ExternalLink, FileText, Stethoscope, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MessageBubbleProps {
  message: UIMessage;
}

const TOOL_NAMES_PATTERN =
  'check_drug_interactions|get_drug_info|set_triage_level|generate_clinical_tags|extract_emr';

// Matches any of: <tool_call>…</tool_call>, <tool_code>…</tool_code>, [TOOL_CALL]…[/TOOL_CALL]
const BLOCK_TAG_RE = /<tool_(?:call|code)>[\s\S]*?<\/tool_(?:call|code)>|\[TOOL_CALLS?\][\s\S]*?\[\/TOOL_CALLS?\]/gi;
// Matches the start of a tool invocation: toolname(  — used to find the cut point
const TOOL_INVOCATION_RE = new RegExp(`\\b(?:${TOOL_NAMES_PATTERN})\\s*\\(`, 'i');

function sanitizeAssistantText(text: string): string {
  // 1. Strip XML/bracket-style tool call blocks and fenced code blocks
  let result = text
    .replace(BLOCK_TAG_RE, '')
    .replace(/```[\s\S]*?```/g, '');

  // 2. Cut at the first tool invocation.
  //    Tool calls always appear at the tail of the model output; nested parentheses
  //    (e.g. ICD-10 codes) make end-matching unreliable, so we simply truncate here.
  const cutIdx = result.search(TOOL_INVOCATION_RE);
  if (cutIdx !== -1) {
    result = result.slice(0, cutIdx);
  }

  return result
    .replace(/\s*\[R\d+\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  const textParts = message.parts.filter((p) => p.type === 'text');
  const fileParts = message.parts.filter((p) => p.type === 'file');

  if (textParts.length === 0 && fileParts.length === 0) return null;

  return (
    <div className={cn('flex gap-3 items-start', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div
        className={cn(
          'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 shadow-sm',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'bg-card border border-border text-primary shadow-sm',
        )}
      >
        {isUser ? <User size={14} /> : <Stethoscope size={14} />}
      </div>

      <div className={cn('max-w-[80%] space-y-2', isUser && 'items-end flex flex-col')}>
        {/* Role label */}
        <p className={cn('text-[10px] font-semibold uppercase tracking-wider mb-1',
          isUser ? 'text-right text-muted-foreground' : 'text-muted-foreground'
        )}>
          {isUser ? 'Patient / Clinician' : 'InsightMD'}
        </p>

        {/* Image attachments */}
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
                    : 'bg-card border-border text-foreground',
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

        {/* Text content */}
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
                  ? 'bg-primary text-primary-foreground rounded-tr-sm'
                  : 'bg-card border border-border text-foreground rounded-tl-sm',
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
      </div>
    </div>
  );
}
