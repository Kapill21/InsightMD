import { createOpenAI } from '@ai-sdk/openai';

const featherlessProvider = createOpenAI({
	apiKey: process.env.FEATHERLESS_API_KEY,
	baseURL: process.env.FEATHERLESS_BASE_URL ?? 'https://api.featherless.ai/v1',
});

// Unified multimodal model for chat, images, and documents.
export const diagnosticModel = featherlessProvider.chat('google/gemma-3-27b-it');

// Lightweight model for fast structured extraction (EMR export, JSON parsing).
// Override with FEATHERLESS_FAST_MODEL env var. Defaults to 4B which is ~5x faster.
export const fastModel = featherlessProvider.chat(
	process.env.FEATHERLESS_FAST_MODEL ?? 'google/gemma-3-4b-it',
);
