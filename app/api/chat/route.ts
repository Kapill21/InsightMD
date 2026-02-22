import { streamText, convertToModelMessages, stepCountIs } from 'ai';
import { diagnosticModel } from '@/lib/ai/model';
import { diagnosticTools } from '@/lib/ai/tools';
import { MEDICAL_SYSTEM_PROMPT } from '@/lib/ai/system-prompt';
import { getMedicalContext } from '@/lib/ai/medical-rag';
import { extractDocumentText } from '@/lib/ai/document-extractor';
import { looksLikeSoapPayload, isSoapGenerationRequest } from '@/lib/emr/detection';

// Allow streaming responses up to 60 seconds on Vercel
export const maxDuration = 60;

// Increase body size limit for image uploads (4MB limit)
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb',
    },
  },
};

type IncomingPart = {
  type?: string;
  text?: string;
  url?: string;
  mediaType?: string;
  filename?: string;
};

type IncomingMessage = {
  id?: string;
  role?: 'user' | 'assistant' | 'system' | string;
  parts?: IncomingPart[];
  content?: string;
};

type NormalizedIncomingMessage = {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  parts: IncomingPart[];
  content?: string;
};

const EXTENSION_MIME_MAP: Record<string, string> = {
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  rtf: 'application/rtf',
};

const TEXT_LIKE_MIME_PREFIXES = ['text/'];
const TEXT_LIKE_MIME_TYPES = new Set([
  'application/json',
  'application/xml',
  'application/xhtml+xml',
]);

function inferMediaType(part: IncomingPart): string {
  if (part.mediaType && part.mediaType.trim().length > 0) return part.mediaType;

  if (part.url?.startsWith('data:')) {
    const match = /^data:([^;,]+)/i.exec(part.url);
    if (match?.[1]) return match[1].toLowerCase();
  }

  const filename = part.filename ?? part.url?.split('?')[0]?.split('/').pop() ?? '';
  const ext = filename.includes('.') ? filename.split('.').pop()?.toLowerCase() : '';

  if (ext && EXTENSION_MIME_MAP[ext]) return EXTENSION_MIME_MAP[ext];

  return 'application/octet-stream';
}

function isTextLikeMediaType(mediaType: string): boolean {
  return (
    TEXT_LIKE_MIME_TYPES.has(mediaType) ||
    TEXT_LIKE_MIME_PREFIXES.some((prefix) => mediaType.startsWith(prefix))
  );
}

function decodeDataUrl(dataUrl: string): { mediaType: string; data: Uint8Array } | null {
  if (!dataUrl.startsWith('data:')) return null;

  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) return null;

  const metadata = dataUrl.slice(5, commaIndex).trim();
  const payload = dataUrl.slice(commaIndex + 1);
  const isBase64 = /;base64/i.test(metadata);
  const mediaType = (metadata.split(';')[0] || 'application/octet-stream').toLowerCase();

  try {
    if (isBase64) {
      const bytes = Buffer.from(payload, 'base64');
      return {
        mediaType,
        data: new Uint8Array(bytes),
      };
    }

    const text = decodeURIComponent(payload);
    const bytes = Buffer.from(text, 'utf-8');
    return {
      mediaType,
      data: new Uint8Array(bytes),
    };
  } catch {
    return null;
  }
}

function truncateText(text: string, maxChars = 6000): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n\n[Document content truncated for length]`;
}

async function getFileBytes(part: IncomingPart, fallbackMediaType: string): Promise<Uint8Array | null> {
  if (part.url?.startsWith('data:')) {
    const decoded = decodeDataUrl(part.url);
    return decoded?.data ?? null;
  }

  if (!part.url || !/^https?:\/\//i.test(part.url)) return null;

  try {
    const response = await fetch(part.url);
    if (!response.ok) return null;

    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.byteLength === 0) return null;

    if (
      fallbackMediaType.startsWith('image/') ||
      isTextLikeMediaType(fallbackMediaType) ||
      fallbackMediaType === 'application/pdf' ||
      fallbackMediaType.includes('wordprocessingml') ||
      fallbackMediaType.includes('spreadsheetml') ||
      fallbackMediaType.includes('presentationml')
    ) {
      return bytes;
    }

    return bytes;
  } catch {
    return null;
  }
}

async function normalizeMessagesForModel(input: unknown): Promise<NormalizedIncomingMessage[]> {
  if (!Array.isArray(input)) return [];

  const normalizedMessages: NormalizedIncomingMessage[] = [];

  for (const raw of input) {
    const message = raw as IncomingMessage;
    const role: 'user' | 'assistant' | 'system' =
      message.role === 'assistant' || message.role === 'system' || message.role === 'user'
        ? message.role
        : 'user';
    const parts = Array.isArray(message.parts) ? message.parts : [];

    const normalizedParts: IncomingPart[] = [];

    for (const rawPart of parts) {
      const part = rawPart as IncomingPart;

      if (part.type === 'text' && typeof part.text === 'string') {
        normalizedParts.push({ type: 'text', text: part.text });
        continue;
      }

      if (part.type !== 'file') continue;

      const mediaType = inferMediaType(part);
      const filename = part.filename ?? 'attachment';

      if (mediaType.startsWith('image/') && part.url) {
        normalizedParts.push({
          type: 'file',
          url: part.url,
          mediaType,
          filename,
        });
        continue;
      }

      const bytes = await getFileBytes(part, mediaType);
      if (bytes) {
        const extracted = await extractDocumentText({
          data: bytes,
          mediaType,
          filename,
        });

        if (extracted.ok && extracted.text.trim().length > 0) {
          normalizedParts.push({
            type: 'text',
            text: `Attached document (${filename}) extracted content:\n${truncateText(extracted.text.trim())}`,
          });
          continue;
        }

        normalizedParts.push({
          type: 'text',
          text: `Attached document (${filename}) could not be reliably read (${mediaType}). ${
            extracted.note ??
            'Ask the user for pasted excerpts or OCR text. Do not infer unseen details.'
          }`,
        });
        continue;
      }

      normalizedParts.push({
        type: 'text',
        text: `Attached document (${filename}) could not be fetched for analysis (${mediaType}). Do not infer document contents. Ask the user to re-upload or paste relevant excerpts.`,
      });
    }

    const content =
      typeof message.content === 'string' && message.content.trim().length > 0
        ? message.content
        : undefined;

    if (normalizedParts.length === 0 && content) {
      normalizedParts.push({ type: 'text', text: content });
    }

    normalizedMessages.push({
      ...message,
      role,
      parts: normalizedParts,
    });
  }

  return normalizedMessages;
}

function getAttachmentAccessHints(input: NormalizedIncomingMessage[]): {
  hasOpaqueDocuments: boolean;
  hasExtractedDocumentText: boolean;
  opaqueDocumentNames: string[];
} {
  let hasOpaqueDocuments = false;
  let hasExtractedDocumentText = false;
  const opaqueNames = new Set<string>();

  for (const message of input) {
    if (!Array.isArray(message.parts)) continue;

    for (const part of message.parts) {
      if (part.type !== 'text' || typeof part.text !== 'string') continue;

      const extractedMatch = part.text.match(/^Attached document \((.+?)\) extracted content:/i);
      if (extractedMatch) {
        hasExtractedDocumentText = true;
        continue;
      }

      const opaqueMatch = part.text.match(/^Attached document \((.+?)\) could not/i);
      if (opaqueMatch) {
        hasOpaqueDocuments = true;
        if (opaqueMatch[1]) opaqueNames.add(opaqueMatch[1]);
        continue;
      }

      const genericOpaqueMatch = part.text.match(/^Attached document:?\s*(.+?)\s*\(/i);
      if (genericOpaqueMatch) {
        hasOpaqueDocuments = true;
        if (genericOpaqueMatch[1]) opaqueNames.add(genericOpaqueMatch[1]);
      }
    }
  }

  return {
    hasOpaqueDocuments,
    hasExtractedDocumentText,
    opaqueDocumentNames: Array.from(opaqueNames),
  };
}

function getLatestUserQuery(messages: unknown[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index] as {
      role?: string;
      content?: string;
      parts?: Array<{ type?: string; text?: string }>;
    };

    if (message?.role !== 'user') continue;

    if (typeof message.content === 'string' && message.content.trim().length > 0) {
      return message.content.trim();
    }

    if (Array.isArray(message.parts)) {
      const text = message.parts
        .filter((part) => part?.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text?.trim())
        .filter((part): part is string => !!part)
        .join(' ')
        .trim();

      if (text.length > 0) return text;
    }
  }

  return '';
}

export async function POST(req: Request) {
  try {
    const key = process.env.FEATHERLESS_API_KEY;

    if (!key) {
      return Response.json(
        {
          error:
            'Server misconfiguration: FEATHERLESS_API_KEY is missing. Add your Featherless API key in .env.local and restart the dev server.',
        },
        { status: 500 },
      );
    }

    const { messages } = await req.json();
    const normalizedMessages = await normalizeMessagesForModel(messages);
    const attachmentHints = getAttachmentAccessHints(normalizedMessages);
    const latestUserQuery = getLatestUserQuery(normalizedMessages);
    const medicalContext = getMedicalContext(latestUserQuery);
    const enforceEmrExtraction =
      looksLikeSoapPayload(latestUserQuery) || isSoapGenerationRequest(latestUserQuery);
    const modelMessages = await convertToModelMessages(
      normalizedMessages as unknown as Parameters<typeof convertToModelMessages>[0],
    );

    const attachmentGuardrailPrompt = attachmentHints.hasOpaqueDocuments
      ? `\n\n## Attachment Access Note\nOne or more attached files could not be reliably parsed (${attachmentHints.opaqueDocumentNames.join(', ')}).\n- Do not claim to have read/reviewed/summarized those files.\n- If asked to summarize or extract details, clearly state that content is unavailable and request pasted text or OCR output.\n- If extracted text is available in the chat, only summarize that visible extracted text.`
      : '';
    const emrForcePrompt = enforceEmrExtraction
      ? `\n\n## Required EMR Tooling\nThe latest user message contains SOAP/EMR-style clinical data or an explicit SOAP generation+export request.\n- Call the \`extract_emr\` tool in this response.\n- Do not ask follow-up questions before calling \`extract_emr\`.\n- Use the user's provided text as tool input.\n- After tool output, provide a concise clinical summary only.`
      : '';

    const result = streamText({
      model: diagnosticModel,
      system: `${MEDICAL_SYSTEM_PROMPT}\n\n${medicalContext.promptBlock}${attachmentGuardrailPrompt}${emrForcePrompt}`,
      messages: modelMessages,
      tools: diagnosticTools,
      toolChoice: enforceEmrExtraction ? { type: 'tool', toolName: 'extract_emr' } : 'auto',
      stopWhen: stepCountIs(5),
      maxRetries: 0,
      temperature: 0.2,
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error('[api/chat] request failed', error);

    const message =
      error instanceof Error
        ? error.message
        : 'Unexpected server error while generating response.';

    const isProviderAuthError =
      /invalid api key|unauthorized|authentication failed|invalid_token|incorrect api key/i.test(
        message,
      );
    const isQuotaError = /quota exceeded|insufficient_quota|429|resource_exhausted|rate limit/i.test(message);

    return Response.json(
      {
        error: isProviderAuthError
          ? 'Authentication failed for the configured AI provider. Verify FEATHERLESS_API_KEY in .env.local and restart the app.'
          : isQuotaError
            ? 'Featherless rate/quota limit reached for the current API key. Wait for reset or use a key with higher limits.'
            : message,
      },
      { status: isQuotaError ? 429 : 500 },
    );
  }
}
