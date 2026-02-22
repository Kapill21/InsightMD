'use client';

import { useRef, useState } from 'react';
import { ImagePreview } from './ImagePreview';
import { VoiceButton } from './VoiceButton';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { Paperclip, Send, ShieldAlert, Square } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (text: string, files?: FileList) => void;
  onStop: () => void;
  isLoading: boolean;
}

export function ChatInput({ onSend, onStop, isLoading }: ChatInputProps) {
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
    <div className="premium-input-container">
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

      <form onSubmit={handleSubmit} className="flex items-center gap-3">
        {/* Main textarea */}
        <div className="flex-1 relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe symptoms, ask about medications, or attach documents/images…"
            rows={1}
            disabled={isLoading}
            className={cn(
              'premium-input',
              isListening && 'border-red-500/50 focus:ring-red-500/30',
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
          className="input-icon"
        >
          <Paperclip size={16} />
        </button>

        {/* Voice input button */}
        <VoiceButton
          isListening={isListening}
          onStart={startListening}
          onStop={stopListening}
          disabled={isLoading}
        />

        {/* Stop / Send button */}
        {isLoading ? (
          <button
            type="button"
            onClick={onStop}
            title="Stop response"
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-all bg-red-600 text-white hover:bg-red-500 shadow-sm shadow-red-500/25"
          >
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            title="Send"
            className={cn(
              'w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-all',
              canSend
                ? 'bg-purple-600 text-white hover:bg-purple-500 shadow-sm shadow-purple-500/25'
                : 'bg-muted text-muted-foreground cursor-not-allowed',
            )}
          >
            <Send size={16} />
          </button>
        )}
      </form>

      <p className="text-[10px] text-muted-foreground mt-2 px-0.5">
        For clinical decision support only. Not a substitute for licensed physician judgment.
        Always verify information independently.
      </p>
    </div>
  );
}
