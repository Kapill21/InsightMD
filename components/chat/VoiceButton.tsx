'use client';

import { Button } from '@/components/ui/button';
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
    <Button
      type="button"
      variant={isListening ? 'destructive' : 'outline'}
      size="icon"
      onClick={isListening ? onStop : onStart}
      disabled={disabled}
      className={cn('shrink-0', isListening && 'animate-pulse')}
      title={isListening ? 'Stop listening' : 'Speak your symptoms'}
    >
      {isListening ? <MicOff size={18} /> : <Mic size={18} />}
    </Button>
  );
}
