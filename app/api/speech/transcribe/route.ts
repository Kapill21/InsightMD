import { NextResponse } from 'next/server';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

function readToken(): string | undefined {
  return (
    process.env.HF_TOKEN ||
    process.env.HUGGINGFACE_API_KEY ||
    process.env.HUGGING_FACE_API_KEY ||
    process.env.HUGGINGFACEHUB_API_TOKEN
  );
}

function readModelId(): string {
  return (
    process.env.HF_MODEL_ID ||
    process.env.HUGGINGFACE_MODEL_ID ||
    process.env.HUGGINGFACE_STT_MODEL ||
    'openai/whisper-large-v3'
  );
}

function modelPath(modelId: string): string {
  return modelId
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

function extractText(payload: unknown): string {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  if (typeof payload === 'object' && payload !== null) {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text;
    if (Array.isArray(payload) && payload.length > 0) {
      const first = payload[0];
      if (typeof first === 'string') return first;
      if (first && typeof first === 'object' && 'text' in first) {
        const firstText = (first as Record<string, unknown>).text;
        if (typeof firstText === 'string') return firstText;
      }
    }
  }
  return '';
}

export async function POST(request: Request) {
  const token = readToken();
  if (!token) {
    return NextResponse.json(
      {
        error:
          'Missing Hugging Face token. Set HF_TOKEN (or HUGGINGFACE_API_KEY) in .env.local and restart.',
      },
      { status: 500 },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No audio file provided.' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: 'Uploaded audio file is empty.' }, { status: 400 });
    }

    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'Audio file is too large. Please keep recordings under 10 MB.' },
        { status: 413 },
      );
    }

    const modelId = readModelId();
    const endpoint =
      process.env.HF_ASR_URL ??
      process.env.HUGGINGFACE_ASR_URL ??
      `https://router.huggingface.co/hf-inference/models/${modelPath(modelId)}`;
    const audio = new Uint8Array(await file.arrayBuffer());

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        // Strip codec params (e.g. "audio/webm;codecs=opus") — HF only accepts the base MIME type.
        'Content-Type': (file.type || 'application/octet-stream').split(';')[0],
      },
      body: audio,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const providerError =
        typeof payload === 'string'
          ? payload
          : ((payload as Record<string, unknown>)?.error as string | undefined) ||
            `Hugging Face request failed with status ${response.status}.`;
      return NextResponse.json({ error: providerError }, { status: response.status });
    }

    const text = extractText(payload).trim();
    if (!text) {
      return NextResponse.json(
        { error: 'Speech transcription returned no text.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true, text, model: modelId });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to transcribe audio.',
      },
      { status: 500 },
    );
  }
}
