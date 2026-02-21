'use client';

import { Mic, MicOff } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VoiceButtonProps {
  isListening: boolean;
  onStart: () => void;
  onStop: () => void;
  disabled?: boolean;
}

export function VoiceButton({ isListening, onStart, onStop, disabled }: VoiceButtonProps) {
  return (
    <button
      type="button"
      onClick={isListening ? onStop : onStart}
      disabled={disabled}
      title={isListening ? 'Stop voice input' : 'Dictate symptoms (voice-to-text)'}
      className={cn(
        'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all border',
        isListening
          ? 'bg-red-600 border-red-600 text-white shadow-md shadow-red-200 animate-pulse'
          : 'bg-card border-border text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5',
        disabled && 'opacity-40 cursor-not-allowed',
      )}
    >
      {isListening ? <MicOff size={15} /> : <Mic size={15} />}
    </button>
  );
}
