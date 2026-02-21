'use client';

import { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { ExternalLink, FileText, Stethoscope, User } from 'lucide-react';

interface MessageBubbleProps {
  message: UIMessage;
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
              {part.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
