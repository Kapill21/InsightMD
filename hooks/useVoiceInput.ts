'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceInputOptions {
  onResult: (transcript: string) => void;
  onError?: (error: string) => void;
  endpoint?: string;
}

function getPreferredMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function extensionForMimeType(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('wav')) return 'wav';
  return 'webm';
}

export function useVoiceInput({
  onResult,
  onError,
  endpoint = '/api/speech/transcribe',
}: UseVoiceInputOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onResultRef.current = onResult;
    onErrorRef.current = onError;
  }, [onError, onResult]);

  useEffect(() => {
    const hasSupport =
      typeof window !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined';
    setIsSupported(hasSupport);

    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
      streamRef.current = null;
      chunksRef.current = [];
    };
  }, []);

  const startListening = useCallback(async () => {
    if (!isSupported || isTranscribing) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getPreferredMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      streamRef.current = stream;
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        onErrorRef.current?.('Voice recording failed. Please try again.');
      };

      recorder.onstart = () => {
        setIsListening(true);
      };

      recorder.onstop = async () => {
        setIsListening(false);
        const blobType = recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        mediaRecorderRef.current = null;

        if (audioBlob.size === 0) {
          onErrorRef.current?.('No audio captured. Please try again.');
          return;
        }

        setIsTranscribing(true);
        try {
          const ext = extensionForMimeType(blobType);
          const file = new File([audioBlob], `dictation.${ext}`, { type: blobType });
          const formData = new FormData();
          formData.append('file', file);

          const response = await fetch(endpoint, {
            method: 'POST',
            body: formData,
          });
          const payload = (await response.json()) as { text?: string; error?: string };

          if (!response.ok) {
            throw new Error(payload.error || 'Transcription failed.');
          }

          const transcript = (payload.text || '').trim();
          if (!transcript) {
            throw new Error('No transcript returned from speech service.');
          }

          onResultRef.current(transcript);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unable to transcribe audio at this time.';
          onErrorRef.current?.(message);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      onErrorRef.current?.(
        name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow mic access and try again.'
          : 'Unable to access microphone. Please check your browser permissions.',
      );
    }
  }, [endpoint, isSupported, isTranscribing]);

  const stopListening = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      return;
    }
    recorder.stop();
  }, []);

  return { isSupported, isListening, isTranscribing, startListening, stopListening };
}
