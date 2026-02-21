'use client';

import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * Voice input hook using the browser-native Web Speech API.
 * Supported in Chrome, Edge, Firefox 103+, Safari 14.1+.
 * No external SDK or API key required.
 *
 * Works the same way medical EHR dictation tools do:
 * click mic -> speak -> transcript appears in the text field.
 */

// ---------- Web Speech API types (not in standard TS DOM lib) ----------
interface ISpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}
interface ISpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}
interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: ISpeechRecognitionEvent) => void) | null;
  onerror: ((event: ISpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface SpeechRecognitionCtor {
  new (): ISpeechRecognition;
}

// ---------- Options ----------
interface UseVoiceInputOptions {
  onResult: (transcript: string) => void;
  onError?: (error: string) => void;
  language?: string;
  /** Keep listening after each final result until explicitly stopped */
  continuous?: boolean;
}

export function useVoiceInput({
  onResult,
  onError,
  language = 'en-US',
  continuous = true,
}: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  // false at SSR; set after mount to avoid hydration mismatch
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<ISpeechRecognition | null>(null);
  const manualStopRef = useRef(false);

  // Detect browser support after mount
  useEffect(() => {
    const win = window as Window & {
      webkitSpeechRecognition?: SpeechRecognitionCtor;
      SpeechRecognition?: SpeechRecognitionCtor;
    };
    setIsSupported(!!win.webkitSpeechRecognition || !!win.SpeechRecognition);
  }, []);

  const startListening = useCallback(async () => {
    const win = window as Window & {
      webkitSpeechRecognition?: SpeechRecognitionCtor;
      SpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.webkitSpeechRecognition ?? win.SpeechRecognition;
    if (!Ctor) {
      const isFirefox = /firefox/i.test(navigator.userAgent);
      if (isFirefox) {
        onError?.(
          'Firefox has limited support for built-in speech recognition. Please use Chrome or Edge for full voice-to-text support.',
        );
      } else {
        onError?.('Speech recognition is not supported in this browser. Try Chrome or Edge.');
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onError?.('Microphone API is unavailable in this browser. Please try Chrome or Edge.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      const msg = err instanceof Error ? err.message : '';
      onError?.(
        name === 'NotAllowedError' || msg.toLowerCase().includes('notallowed')
          ? 'Microphone permission denied. Please click the lock icon in your browser bar and allow microphone access.'
          : 'Unable to access microphone. Please check browser permissions and your connected input device.',
      );
      return;
    }

    // Stop any existing session before starting a new one
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }

    const recognition = new Ctor();
    recognition.continuous = continuous;
    recognition.interimResults = false;          // only fire on final results
    recognition.lang = language;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      manualStopRef.current = false;
      setIsListening(true);
    };

    recognition.onresult = (event: ISpeechRecognitionEvent) => {
      // Collect all new final results since the last resultIndex
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript;
        }
      }
      if (transcript) {
        onResult(transcript.trim());
      }
    };

    recognition.onerror = (event: ISpeechRecognitionErrorEvent) => {
      // 'aborted' fires when WE call stop/abort  not a real error
      if (event.error === 'aborted') return;

      setIsListening(false);
      recognitionRef.current = null;

      switch (event.error) {
        case 'not-allowed':
          onError?.('Microphone access denied. Please allow mic access in your browser settings and reload.');
          break;
        case 'no-speech':
          onError?.('No speech detected. Please try again and speak clearly into your microphone.');
          break;
        case 'audio-capture':
          onError?.('No microphone found. Please connect a microphone and try again.');
          break;
        case 'network':
          onError?.('Network error during speech recognition. Check your internet connection.');
          break;
        default:
          onError?.('Speech recognition error: ' + (event.error || 'unknown') + '. Please try again.');
      }
    };

    recognition.onend = () => {
      // If the user didn't manually stop and continuous is on,
      // the browser sometimes auto-stops  restart automatically.
      if (!manualStopRef.current && continuous) {
        try {
          recognition.start();
          return;
        } catch {
          // Could not restart  fall through to stop
        }
      }
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (err) {
      setIsListening(false);
      recognitionRef.current = null;
      onError?.('Failed to start speech recognition. ' + (err instanceof Error ? err.message : ''));
    }
  }, [onResult, onError, language, continuous]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  return { isListening, isSupported, startListening, stopListening };
}
