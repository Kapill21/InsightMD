import { createGroq } from '@ai-sdk/groq';

const groqProvider = createGroq({
	apiKey: process.env.GROQ_API_KEY,
});

// Primary chat model (fast and strong for reasoning/tool use).
export const diagnosticModel = groqProvider('llama-3.3-70b-versatile');
