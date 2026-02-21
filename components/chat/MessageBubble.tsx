'use client';

import { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { Stethoscope, User } from 'lucide-react';

interface MessageBubbleProps {
  message: UIMessage;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';

  // Extract only text parts for the bubble
  const textParts = message.parts.filter((p) => p.type === 'text');

  // Extract image file parts
  const fileParts = message.parts.filter((p) => p.type === 'file');

  if (textParts.length === 0 && fileParts.length === 0) return null;

  return (
    <div className={cn('flex gap-3 items-start', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div
        className={cn(
          'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'bg-secondary border border-border text-secondary-foreground',
        )}
      >
        {isUser ? <User size={15} /> : <Stethoscope size={15} />}
      </div>

      <div className={cn('max-w-[80%] space-y-2', isUser && 'items-end flex flex-col')}>
        {/* Image attachments */}
        {fileParts.map((part, i) => {
          if (part.type !== 'file') return null;
          const filePart = part as { type: 'file'; mediaType: string; url: string };
          if (!filePart.mediaType?.startsWith('image/')) return null;
          return (
            <div key={i} className="rounded-xl overflow-hidden max-w-xs border border-border">
              <img
                src={filePart.url}
                alt="Uploaded medical image"
                className="w-full h-auto object-cover max-h-64"
              />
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
                'rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                isUser
                  ? 'bg-primary text-primary-foreground rounded-tr-sm'
                  : 'bg-muted rounded-tl-sm',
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
