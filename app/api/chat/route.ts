import { streamText, convertToModelMessages, stepCountIs } from 'ai';
import { diagnosticModel } from '@/lib/ai/model';
import { diagnosticTools } from '@/lib/ai/tools';
import { MEDICAL_SYSTEM_PROMPT } from '@/lib/ai/system-prompt';

// Allow streaming responses up to 60 seconds on Vercel
export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: diagnosticModel,
    system: MEDICAL_SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: diagnosticTools,
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse();
}
