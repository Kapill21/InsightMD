import JSZip from 'jszip';
import * as XLSX from 'xlsx';

interface ExtractionInput {
  data: Uint8Array;
  mediaType: string;
  filename?: string;
}

export interface ExtractionResult {
  ok: boolean;
  text: string;
  note?: string;
}

const MAX_EXTRACTED_CHARS = 24000;

function clampText(text: string): string {
  const normalized = text.replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim();
  if (normalized.length <= MAX_EXTRACTED_CHARS) return normalized;
  return `${normalized.slice(0, MAX_EXTRACTED_CHARS)}\n\n[Extracted text truncated for length]`;
}

function stripXmlTags(input: string): string {
  return input
    .replace(/<\/?a:[^>]*>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferExt(filename?: string): string {
  if (!filename || !filename.includes('.')) return '';
  return filename.split('.').pop()?.toLowerCase() ?? '';
}

function decodeUtf8(data: Uint8Array): string {
  return Buffer.from(data).toString('utf-8');
}

async function extractPdf(data: Uint8Array): Promise<string> {
  const pdfParseModule = await import('pdf-parse');
  const pdfParse = (pdfParseModule.default ?? pdfParseModule) as unknown as (
    buffer: Buffer,
  ) => Promise<{ text?: string }>;

  const parsed = await pdfParse(Buffer.from(data));
  return parsed.text ?? '';
}

async function extractDocx(data: Uint8Array): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer: Buffer.from(data) });
  return result.value ?? '';
}

function extractXlsx(data: Uint8Array): string {
  const workbook = XLSX.read(data, { type: 'array' });
  const sheetNames = workbook.SheetNames.slice(0, 5);

  const sections = sheetNames.map((name) => {
    const worksheet = workbook.Sheets[name];
    const csv = XLSX.utils.sheet_to_csv(worksheet, { blankrows: false }).trim();
    return `Sheet: ${name}\n${csv}`;
  });

  return sections.join('\n\n');
}

async function extractPptx(data: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(data);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const slides: string[] = [];

  for (const [index, slideName] of slideFiles.entries()) {
    const xml = await zip.files[slideName].async('string');
    const text = stripXmlTags(xml);
    if (text.length > 0) {
      slides.push(`Slide ${index + 1}: ${text}`);
    }
  }

  return slides.join('\n\n');
}

function extractRtf(data: Uint8Array): string {
  const raw = decodeUtf8(data);
  return raw
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
    .replace(/\\[a-z]+\d* ?/g, ' ')
    .replace(/[{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function extractDocumentText(input: ExtractionInput): Promise<ExtractionResult> {
  const ext = inferExt(input.filename);
  const mediaType = input.mediaType.toLowerCase();

  try {
    let text = '';

    if (mediaType === 'application/pdf' || ext === 'pdf') {
      text = await extractPdf(input.data);
    } else if (
      mediaType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      ext === 'docx'
    ) {
      text = await extractDocx(input.data);
    } else if (
      mediaType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      ext === 'xlsx'
    ) {
      text = extractXlsx(input.data);
    } else if (
      mediaType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
      ext === 'pptx'
    ) {
      text = await extractPptx(input.data);
    } else if (mediaType === 'application/rtf' || ext === 'rtf') {
      text = extractRtf(input.data);
    } else if (
      mediaType.startsWith('text/') ||
      mediaType === 'application/json' ||
      mediaType === 'application/xml' ||
      mediaType === 'application/xhtml+xml' ||
      mediaType === 'application/csv' ||
      ext === 'txt' ||
      ext === 'md' ||
      ext === 'csv' ||
      ext === 'json' ||
      ext === 'xml' ||
      ext === 'html' ||
      ext === 'htm'
    ) {
      text = decodeUtf8(input.data);
    } else {
      return {
        ok: false,
        text: '',
        note: 'Unsupported attachment type for server-side text extraction.',
      };
    }

    const normalized = clampText(text);
    if (!normalized) {
      return {
        ok: false,
        text: '',
        note: 'No extractable text found in this document (possibly scanned image-only content).',
      };
    }

    return { ok: true, text: normalized };
  } catch {
    return {
      ok: false,
      text: '',
      note: 'Document parsing failed on server. Ask user for pasted excerpts or OCR text.',
    };
  }
}
