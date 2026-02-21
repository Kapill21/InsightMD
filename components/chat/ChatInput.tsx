'use client';

import { useRef, useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { ImagePreview } from './ImagePreview';
import { VoiceButton } from './VoiceButton';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { Paperclip, Send } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (text: string, files?: FileList) => void;
  isLoading: boolean;
}

export function ChatInput({ onSend, isLoading }: ChatInputProps) {
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<FileList | undefined>();
  const [voiceError, setVoiceError] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const { isListening, isSupported, startListening, stopListening } = useVoiceInput({
    onResult: (transcript) => {
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setVoiceError('');
    },
    onError: (error) => setVoiceError(error),
  });

  const canSend = (input.trim().length > 0 || (files && files.length > 0)) && !isLoading;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    onSend(input.trim(), files);
    setInput('');
    setFiles(undefined);
    setVoiceError('');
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
    // Check file size (max 4MB per file)
    for (const file of Array.from(newFiles)) {
      if (file.size > 4 * 1024 * 1024) {
        setVoiceError(`Image "${file.name}" is too large. Max size is 4MB.`);
        return;
      }
    }
    setFiles(newFiles);
    setVoiceError('');
  };

  return (
    <div className="border-t border-border bg-background/80 backdrop-blur-sm px-4 pt-3 pb-4">
      {/* Image previews */}
      {files && files.length > 0 && (
        <div className="flex gap-2 mb-2">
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

      {/* Voice error / hint */}
      {voiceError && (
        <p className="text-xs text-destructive mb-1.5 px-1">{voiceError}</p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isListening
              ? '🎤 Listening... speak your symptoms'
              : 'Describe your symptoms... (Enter to send, Shift+Enter for new line)'
          }
          className={cn(
            'min-h-[52px] max-h-40 resize-none flex-1',
            isListening && 'border-red-400 focus-visible:ring-red-400',
          )}
          disabled={isLoading}
        />

        {/* Hidden file input */}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleFileChange}
          multiple
        />

        {/* Attach image button */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => fileRef.current?.click()}
          disabled={isLoading}
          title="Attach an image (skin condition, rash, wound, etc.)"
          className="shrink-0"
        >
          <Paperclip size={18} />
        </Button>

        {/* Voice input button (Chrome/Edge only) */}
        {isSupported && (
          <VoiceButton
            isListening={isListening}
            onStart={startListening}
            onStop={stopListening}
            disabled={isLoading}
          />
        )}

        {/* Send button */}
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          className="shrink-0"
          title="Send message"
        >
          <Send size={18} />
        </Button>
      </form>

      <p className="text-xs text-muted-foreground mt-2 px-1">
        For educational purposes only. Not a substitute for professional medical advice.
      </p>
    </div>
  );
}
