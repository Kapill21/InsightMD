import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sendToConfiguredEmr } from '@/lib/emr/send-export';

const conditionSchema = z.object({
  display: z.string().min(1),
  code: z.string().optional(),
  clinicalStatus: z.string().optional(),
});

const observationSchema = z.object({
  display: z.string().min(1),
  value: z.union([z.string(), z.number()]),
  unit: z.string().optional(),
  code: z.string().optional(),
});

const soapObjectSchema = z.object({
  subjective: z.string().optional(),
  objective: z.string().optional(),
  assessment: z.string().optional(),
  plan: z.string().optional(),
});

const exportSchema = z.object({
  transcript: z.string().min(1),
  soapNote: z.union([z.string().min(1), soapObjectSchema]),
  conditions: z.array(z.union([z.string(), conditionSchema])).optional(),
  keyObservations: z.array(z.union([z.string(), observationSchema])).optional(),
  patient: z
    .object({
      externalId: z.string().optional(),
      name: z.string().optional(),
      gender: z.string().optional(),
      birthDate: z.string().optional(),
    })
    .optional(),
  encounter: z
    .object({
      reason: z.string().optional(),
      startedAt: z.string().optional(),
      endedAt: z.string().optional(),
      classCode: z.string().optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const parsedBody = exportSchema.safeParse(await request.json());
  if (!parsedBody.success) {
    return NextResponse.json(
      { ok: false, error: parsedBody.error.flatten() },
      { status: 400 },
    );
  }

  const result = await sendToConfiguredEmr(parsedBody.data);
  return NextResponse.json(result.body, { status: result.status });
}
