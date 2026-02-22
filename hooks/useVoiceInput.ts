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

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    webkitSpeechRecognition?: SpeechRecognitionCtor;
    SpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.webkitSpeechRecognition ?? win.SpeechRecognition ?? null;
}

function getBrowserInfo(): { name: string; isOpera: boolean; isChrome: boolean; isEdge: boolean; isFirefox: boolean } {
  const ua = navigator.userAgent;
  const isOpera = /OPR|Opera/i.test(ua);
  const isEdge = /Edg/i.test(ua);
  const isChrome = /Chrome/i.test(ua) && !isOpera && !isEdge;
  const isFirefox = /Firefox/i.test(ua);
  
  let name = 'Unknown';
  if (isOpera) name = 'Opera';
  else if (isEdge) name = 'Edge';
  else if (isChrome) name = 'Chrome';
  else if (isFirefox) name = 'Firefox';
  
  return { name, isOpera, isChrome, isEdge, isFirefox };
}

// ---------- Options ----------
interface UseVoiceInputOptions {
  onResult: (transcript: string) => void;
  /** Called with interim (in-progress) transcripts for real-time feedback */
  onInterim?: (transcript: string) => void;
  onError?: (error: string) => void;
  language?: string;
}

export function useVoiceInput({
  onResult,
  onInterim,
  onError,
  language = 'en-US',
}: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  
  // Use refs to store the latest callbacks to avoid stale closures
  const onResultRef = useRef(onResult);
  const onInterimRef = useRef(onInterim);
  const onErrorRef = useRef(onError);
  
  // Update refs when callbacks change
  useEffect(() => {
    onResultRef.current = onResult;
    onInterimRef.current = onInterim;
    onErrorRef.current = onError;
  }, [onResult, onInterim, onError]);
  
  const recognitionRef = useRef<ISpeechRecognition | null>(null);
  const shouldBeListeningRef = useRef(false);
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartAttemptsRef = useRef(0);
  const maxRestartAttempts = 50; // Allow many restarts before giving up

  // Detect browser support after mount
  useEffect(() => {
    setIsSupported(!!getSpeechRecognitionCtor());
    
    // Cleanup on unmount
    return () => {
      shouldBeListeningRef.current = false;
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const scheduleRestart = useCallback(() => {
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
    }
    
    if (!shouldBeListeningRef.current) {
      return;
    }
    
    if (restartAttemptsRef.current >= maxRestartAttempts) {
      console.log('[Voice] Max restart attempts reached, stopping');
      shouldBeListeningRef.current = false;
      setIsListening(false);
      onErrorRef.current?.('Voice recognition stopped after too many restarts. Please try again.');
      return;
    }
    
    restartAttemptsRef.current++;
    const delay = Math.min(100 + restartAttemptsRef.current * 50, 500);
    
    console.log('[Voice] Scheduling restart in', delay, 'ms (attempt', restartAttemptsRef.current, ')');
    
    restartTimeoutRef.current = setTimeout(() => {
      if (shouldBeListeningRef.current) {
        startRecognitionInstance();
      }
    }, delay);
  }, []);

  const startRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      console.log('[Voice] No speech recognition constructor available');
      return;
    }
    
    // Clean up any existing instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    
    console.log('[Voice] Creating new recognition instance');
    
    const recognition = new Ctor();
    
    // For Opera, try without continuous mode as it can cause issues
    const browser = getBrowserInfo();
    recognition.continuous = !browser.isOpera; // Disable continuous for Opera
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.maxAlternatives = 1;
    
    console.log('[Voice] Recognition config:', {
      continuous: recognition.continuous,
      interimResults: recognition.interimResults,
      lang: recognition.lang
    });

    recognition.onstart = () => {
      console.log('[Voice] ✓ Recognition started successfully');
      restartAttemptsRef.current = 0; // Reset on successful start
      setIsListening(true);
    };

    recognition.onresult = (event: ISpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';
      
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          finalTranscript += text;
        } else {
          interimTranscript += text;
        }
      }
      
      console.log('[Voice] Result:', { final: finalTranscript, interim: interimTranscript });
      
      if (interimTranscript) {
        onInterimRef.current?.(interimTranscript);
      }
      
      if (finalTranscript) {
        onResultRef.current(finalTranscript.trim());
      }
    };

    recognition.onerror = (event: ISpeechRecognitionErrorEvent) => {
      console.log('[Voice] Error event:', event.error, 'message:', (event as ISpeechRecognitionErrorEvent & { message?: string }).message);
      
      // These errors are recoverable - just let onend handle restart
      if (event.error === 'aborted' || event.error === 'no-speech') {
        return;
      }

      // Fatal errors - stop completely
      shouldBeListeningRef.current = false;
      setIsListening(false);
      
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current);
        restartTimeoutRef.current = null;
      }

      switch (event.error) {
        case 'not-allowed':
          onErrorRef.current?.('Microphone access denied. Please allow mic access in your browser settings and reload.');
          break;
        case 'audio-capture':
          onErrorRef.current?.('No microphone found. Please connect a microphone and try again.');
          break;
        case 'network':
          onErrorRef.current?.('Network error during speech recognition. Check your internet connection.');
          break;
        case 'service-not-allowed':
          onErrorRef.current?.('Speech recognition service not available. Please try Chrome or Edge browser.');
          break;
        default:
          onErrorRef.current?.('Speech recognition error: ' + (event.error || 'unknown'));
      }
    };

    recognition.onend = () => {
      console.log('[Voice] Recognition ended, shouldBeListening:', shouldBeListeningRef.current);
      recognitionRef.current = null;
      
      if (shouldBeListeningRef.current) {
        scheduleRestart();
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      console.log('[Voice] start() called successfully');
    } catch (err) {
      console.error('[Voice] Failed to start:', err);
      recognitionRef.current = null;
      
      if (shouldBeListeningRef.current) {
        scheduleRestart();
      } else {
        setIsListening(false);
      }
    }
  }, [language, scheduleRestart]);
  
  const startListening = useCallback(async () => {
    const browser = getBrowserInfo();
    console.log('[Voice] startListening called, browser:', browser.name);
    
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.(
        browser.isFirefox
          ? 'Firefox has limited speech recognition support. Please use Chrome or Edge.'
          : 'Speech recognition is not supported in this browser. Try Chrome or Edge.'
      );
      return;
    }

    // Opera has known issues with Web Speech API - show warning
    if (browser.isOpera) {
      console.warn('[Voice] Opera detected - Web Speech API has known issues in Opera.');
      onErrorRef.current?.('Voice input may not work reliably in Opera. For best results, please use Chrome or Edge.');
      // Still try to proceed, but user is warned
    }

    // Check microphone permission first
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        console.log('[Voice] Requesting microphone permission...');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        console.log('[Voice] ✓ Microphone permission granted, tracks:', stream.getAudioTracks().length);
        
        // Log audio track info for debugging
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          console.log('[Voice] Audio track:', audioTrack.label, 'enabled:', audioTrack.enabled, 'muted:', audioTrack.muted);
        }
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      } catch (err) {
        console.error('[Voice] Microphone permission error:', err);
        const name = err instanceof DOMException ? err.name : '';
        onErrorRef.current?.(
          name === 'NotAllowedError'
            ? 'Microphone permission denied. Please allow mic access and try again.'
            : 'Unable to access microphone. Please check your browser permissions.'
        );
        return;
      }
    }

    // Set flags
    shouldBeListeningRef.current = true;
    restartAttemptsRef.current = 0;
    
    // Clear any pending restart
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    
    // Start recognition
    startRecognitionInstance();
  }, [startRecognitionInstance]);

  const stopListening = useCallback(() => {
    console.log('[Voice] stopListening called');
    shouldBeListeningRef.current = false;
    
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    
    setIsListening(false);
  }, []);

  return { isListening, isSupported, startListening, stopListening };
}
