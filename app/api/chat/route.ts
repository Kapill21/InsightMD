import { streamText, convertToModelMessages, stepCountIs } from 'ai';
import { diagnosticModel } from '@/lib/ai/model';
import { diagnosticTools } from '@/lib/ai/tools';
import { MEDICAL_SYSTEM_PROMPT } from '@/lib/ai/system-prompt';

// Allow streaming responses up to 60 seconds on Vercel
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const key = process.env.GROQ_API_KEY;

    if (!key) {
      return Response.json(
        {
          error:
            'Server misconfiguration: GROQ_API_KEY is missing. Add your Groq API key in .env.local and restart the dev server.',
        },
        { status: 500 },
      );
    }

    const { messages } = await req.json();

    const result = streamText({
      model: diagnosticModel,
      system: MEDICAL_SYSTEM_PROMPT,
      messages: await convertToModelMessages(messages),
      tools: diagnosticTools,
      stopWhen: stepCountIs(5),
      maxRetries: 0,
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    console.error('[api/chat] request failed', error);

    const message =
      error instanceof Error
        ? error.message
        : 'Unexpected server error while generating response.';

    const isGoogleAuthError =
      /API keys are not supported by this API|Expected OAuth2 access token|assert a principal|invalid api key|unauthorized/i.test(
        message,
      );
    const isQuotaError = /quota exceeded|429|resource_exhausted|rate limit/i.test(message);

    return Response.json(
      {
        error: isGoogleAuthError
          ? 'Authentication failed for the configured AI provider. Verify GROQ_API_KEY in .env.local and restart the app.'
          : isQuotaError
            ? 'Groq rate/quota limit reached for the current API key. Wait for reset or use a key with higher limits.'
            : message,
      },
      { status: isQuotaError ? 429 : 500 },
    );
  }
}
