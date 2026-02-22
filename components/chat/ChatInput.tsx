'use client';

import { useRef, useState, useEffect } from 'react';
import { ImagePreview } from './ImagePreview';
import { VoiceButton } from './VoiceButton';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { Paperclip, Send, ShieldAlert, Square } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (text: string, files?: FileList) => void;
  onStop: () => void;
  isLoading: boolean;
  mode: 'triage' | 'speech-to-text';
}

export function ChatInput({ onSend, onStop, isLoading, mode }: ChatInputProps) {
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<FileList | undefined>();
  const [error, setError] = useState<string>('');
  const [isMobile, setIsMobile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isSpeechMode = mode === 'speech-to-text';
  const allowVoiceInput = isSpeechMode;
  const allowTextTyping = !isSpeechMode;
  const allowFileUpload = !isSpeechMode;

  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  };

  useEffect(() => {
    adjustTextareaHeight();
  }, [input]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const { isListening, isSupported, isTranscribing, startListening, stopListening } = useVoiceInput({
    onResult: (transcript) => {
      if (isSpeechMode) {
        // Auto-submit immediately in speech mode — no manual Send press needed.
        setError('');
        onSend(transcript.trim());
      } else {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        setError('');
      }
    },
    onError: (err) => setError(err),
  });

  const canSend =
    (input.trim().length > 0 || (allowFileUpload && files && files.length > 0)) &&
    !isLoading &&
    !isTranscribing;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    onSend(input.trim(), allowFileUpload ? files : undefined);
    setInput('');
    setFiles(undefined);
    setError('');
    if (fileRef.current) fileRef.current.value = '';
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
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

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-1.5 mb-2">
          <ShieldAlert size={12} className="shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}

      {(isListening || (isSpeechMode && isTranscribing)) && (
        <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 rounded-lg px-3 py-1.5 mb-2 font-medium">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block shrink-0" />
          {isTranscribing ? (
            <span className="truncate">Transcribing audio with Hugging Face...</span>
          ) : (
            <>
              <span className="hidden sm:inline">Listening - speak clearly...</span>
              <span className="sm:hidden">Listening...</span>
            </>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              if (!allowTextTyping) return;
              setInput(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isSpeechMode
                ? isMobile
                  ? 'Use mic to dictate clinical notes...'
                  : 'Speech to Text Engine: use the mic to dictate clinician notes or patient interviews...'
                : isMobile
                  ? 'Describe symptoms...'
                  : 'Describe symptoms, conditions, or ask about medications...'
            }
            rows={1}
            disabled={isLoading || isTranscribing}
            readOnly={!allowTextTyping}
            className={cn(
              'premium-input',
              !allowTextTyping && 'opacity-90 cursor-not-allowed',
              isListening && 'border-red-500/50 focus:ring-red-500/30',
            )}
          />
        </div>

        {allowFileUpload && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf,text/plain,text/markdown,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/rtf,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet,application/vnd.oasis.opendocument.presentation,application/json,text/xml,application/xml,text/html"
              className="hidden"
              onChange={handleFileChange}
              multiple
            />

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isLoading || isTranscribing}
              title="Attach"
              className="input-icon"
            >
              <Paperclip size={15} />
            </button>
          </>
        )}

        {allowVoiceInput && (
          <VoiceButton
            isListening={isListening}
            onStart={() => {
              if (!isSupported) {
                setError('Voice input is not supported in this browser.');
                return;
              }
              setError('');
              void startListening();
            }}
            onStop={() => {
              stopListening();
            }}
            disabled={isLoading || isTranscribing}
          />
        )}

        {isLoading ? (
          <button
            type="button"
            onClick={onStop}
            title="Stop"
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all bg-red-600 text-white hover:bg-red-500"
          >
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            title="Send"
            className={cn(
              'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all',
              canSend
                ? 'bg-purple-600 text-white hover:bg-purple-500'
                : 'bg-muted text-muted-foreground cursor-not-allowed',
            )}
          >
            <Send size={15} />
          </button>
        )}
      </form>

      <p className="hidden sm:block text-[10px] text-muted-foreground mt-2 leading-tight">
        For clinical decision support only. Not a substitute for licensed physician judgment.
      </p>
    </div>
  );
}
