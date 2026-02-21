import { google } from '@ai-sdk/google';

// Using Gemini 2.0 Flash for fast, multimodal medical analysis (supports images and documents)
export const diagnosticModel = google('gemini-2.0-flash');
