'use client';

import { useRef, useState } from 'react';
import { ImagePreview } from './ImagePreview';
import { VoiceButton } from './VoiceButton';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { Paperclip, Send, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (text: string, files?: FileList) => void;
  isLoading: boolean;
}

export function ChatInput({ onSend, isLoading }: ChatInputProps) {
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<FileList | undefined>();
  const [error, setError] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const { isListening, isSupported, startListening, stopListening } = useVoiceInput({
    onResult: (transcript) => {
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setError('');
    },
    onError: (err) => setError(err),
  });

  const canSend = (input.trim().length > 0 || (files && files.length > 0)) && !isLoading;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    onSend(input.trim(), files);
    setInput('');
    setFiles(undefined);
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFiles = e.target.files;
    if (!newFiles || newFiles.length === 0) return;
    for (const file of Array.from(newFiles)) {
      if (file.size > 10 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 10 MB limit per attachment.`);
        return;
      }
    }
    setFiles(newFiles);
    setError('');
  };

  return (
    <div className="border-t border-border bg-card/80 backdrop-blur-sm px-4 pt-3 pb-4 shadow-[0_-1px_0_rgba(0,0,0,0.04)]">
      {/* File previews */}
      {files && files.length > 0 && (
        <div className="flex gap-2 mb-2.5">
          {Array.from(files).map((file, i) => (
            <ImagePreview
              key={i}
              file={file}
              onRemove={() => {
                setFiles(undefined);
                if (fileRef.current) fileRef.current.value = '';
              }}
            />
          ))}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-1.5 text-xs text-destructive bg-destructive/8 border border-destructive/20 rounded-md px-3 py-1.5 mb-2">
          <ShieldAlert size={12} />
          {error}
        </div>
      )}

      {/* Listening indicator */}
      {isListening && (
        <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-1.5 mb-2 font-medium">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block" />
          Listening — speak your symptoms clearly…
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        {/* Main textarea */}
        <div className="flex-1 relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe symptoms, ask about medications, or attach documents/images…"
            rows={2}
            disabled={isLoading}
            className={cn(
              'w-full resize-none rounded-xl border bg-background px-3.5 py-2.5 text-sm',
              'placeholder:text-muted-foreground/60',
              'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50',
              'transition-colors disabled:opacity-50',
              'min-h-[52px] max-h-40',
              isListening && 'border-red-300 focus:ring-red-300/30',
            )}
          />
        </div>

        {/* Hidden file input */}
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf,text/plain,text/markdown,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/rtf,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet,application/vnd.oasis.opendocument.presentation,application/json,text/xml,application/xml,text/html"
          className="hidden"
          onChange={handleFileChange}
          multiple
        />

        {/* Attach button */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={isLoading}
          title="Attach image or document (max 10 MB each)"
          className="w-9 h-9 rounded-lg border border-border bg-card text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 flex items-center justify-center shrink-0 transition-all disabled:opacity-40"
        >
          <Paperclip size={15} />
        </button>

        {/* Voice input button */}
        <VoiceButton
          isListening={isListening}
          onStart={startListening}
          onStop={stopListening}
          disabled={isLoading}
        />

        {/* Send button */}
        <button
          type="submit"
          disabled={!canSend}
          title="Send"
          className={cn(
            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all',
            canSend
              ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm'
              : 'bg-muted text-muted-foreground cursor-not-allowed',
          )}
        >
          <Send size={15} />
        </button>
      </form>

      <p className="text-[10px] text-muted-foreground/60 mt-2 px-0.5">
        For clinical decision support only. Not a substitute for licensed physician judgment.
        Always verify information independently.
      </p>
    </div>
  );
}
