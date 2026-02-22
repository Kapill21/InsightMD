import { tool } from 'ai';
import { z } from 'zod';
import { checkAllPairInteractions, getDrugLabel } from '@/lib/api/openfda';
import { DrugInteractionResult, DrugInfo, ClinicalTags } from '@/types/chat';
import { extractEMREntry } from '@/lib/ai/emr-extractor';

export const diagnosticTools = {
  check_drug_interactions: tool({
    description:
      'Check for interactions between a list of drugs using FDA label data. Use this whenever a user mentions medications they are taking, asks about combining drugs, or when drug interactions are relevant to their symptoms or treatment.',
    inputSchema: z.object({
      drugs: z
        .array(z.string())
        .min(2)
        .describe(
          'Array of drug names to check. Include both generic and brand names when known. Minimum 2 drugs required.',
        ),
    }),
    execute: async ({ drugs }): Promise<DrugInteractionResult> => {
      const interactionResults = await checkAllPairInteractions(drugs);

      const interactions = interactionResults.map((r) => ({
        drug1: r.drug,
        drug2: r.interactsWith[0],
        severity: 'unknown' as const,
        description:
          r.labelExcerpt || 'Interaction noted in FDA label data. Consult your pharmacist.',
        source: 'OpenFDA' as const,
      }));

      return {
        drugs,
        interactions,
        checkedAt: new Date().toISOString(),
        noInteractionsFound: interactions.length === 0,
      };
    },
  }),

  set_triage_level: tool({
    description:
      'Set the triage recommendation for the current patient assessment. ALWAYS call this tool when providing a clinical differential diagnosis or assessment. This displays a visual triage indicator to the user.',
    inputSchema: z.object({
      level: z
        .enum(['self-care', 'telehealth', 'urgent-care', 'er'])
        .describe('The recommended triage level based on symptom severity and urgency'),
      reasoning: z
        .string()
        .describe(
          '1–2 sentence explanation of why this triage level was chosen based on the symptoms',
        ),
      timeframe: z
        .string()
        .describe(
          'How soon the patient should seek care. Examples: "No rush — monitor symptoms", "Within 24–48 hours", "Today", "Immediately — call 911"',
        ),
      primaryConcern: z
        .string()
        .describe(
          'The most likely diagnosis or the primary clinical concern driving this recommendation',
        ),
    }),
    execute: async (assessment) => {
      // Display-only tool: returns its own input so the frontend can render the TriageBadge.
      // No external API call needed.
      return assessment;
    },
  }),

  generate_clinical_tags: tool({
    description:
      'Generate structured clinical tags for detected conditions, medication recommendations, and red flags from the current patient presentation. Call this tool alongside or after set_triage_level whenever you have enough information to identify likely conditions. Always call this when providing a differential diagnosis.',
    inputSchema: z.object({
      conditions: z
        .array(
          z.object({
            name: z.string().describe('Condition name (e.g. "Community-Acquired Pneumonia")'),
            icd10: z.string().optional().describe('ICD-10 code (e.g. "J18.9")'),
            severity: z.enum(['mild', 'moderate', 'severe', 'critical']),
            confidence: z.enum(['high', 'medium', 'low']),
            redFlags: z.array(z.string()).optional().describe('Specific red flag features present'),
          }),
        )
        .describe('Identified or suspected conditions from the presentation'),
      medications: z
        .array(
          z.object({
            name: z.string().describe('Drug name (generic preferred)'),
            category: z.enum(['first-line', 'alternative', 'adjunct']),
            indication: z.string().describe('Which condition this treats'),
            typicalDose: z.string().optional().describe('e.g. "500mg TID × 7 days"'),
            notes: z.string().optional().describe('Allergy notes, monitoring, or contraindications'),
          }),
        )
        .describe('Medication recommendations for the identified conditions'),
      redFlags: z
        .array(z.string())
        .describe('Global red flag symptoms that warrant immediate attention'),
      clinicalScore: z
        .object({
          name: z.string().describe('Score name (e.g. "CURB-65", "Wells Score")'),
          value: z.string().describe('Calculated value or category'),
          interpretation: z.string().describe('What the score means clinically'),
        })
        .optional()
        .describe('Relevant validated clinical scoring tool if applicable'),
    }),
    execute: async (tags): Promise<ClinicalTags> => tags,
  }),

  extract_emr: tool({
    description:
      'Extract a structured EMR (Electronic Medical Record) entry in SOAP format from clinician dictation, patient interview transcripts, or uploaded clinical documents. Call this tool when the user provides clinical notes, dictates patient encounter information, pastes a document, or explicitly asks to generate or structure an EMR/SOAP note.',
    inputSchema: z.object({
      text: z
        .string()
        .describe(
          'The raw clinical text to extract EMR data from — dictation transcript, interview notes, or document content',
        ),
      sourceType: z
        .enum(['dictation', 'interview', 'document', 'mixed'])
        .default('mixed')
        .describe('The source type of the clinical text'),
    }),
    execute: async ({ text, sourceType }) => {
      return extractEMREntry(text, sourceType);
    },
  }),

  get_drug_info: tool({
    description:
      'Get basic information about a drug including its approved uses, common side effects, and important warnings. Use when a user asks about a specific medication.',
    inputSchema: z.object({
      drugName: z.string().describe('The name of the drug to look up (brand or generic name)'),
    }),
    execute: async ({ drugName }): Promise<DrugInfo> => {
      try {
        const label = await getDrugLabel(drugName) as Record<string, unknown> | null;

        if (!label) {
          return {
            drugName,
            found: false,
            message: 'Drug not found in FDA label database. Please verify the drug name.',
          };
        }

        const openFdaField = label.openfda as Record<string, string[]> | undefined;
        const getFirst = (arr: string[] | undefined) => arr?.[0];

        return {
          drugName,
          found: true,
          genericName: getFirst(openFdaField?.generic_name) ?? 'Unknown',
          brandName: getFirst(openFdaField?.brand_name) ?? drugName,
          manufacturer: getFirst(openFdaField?.manufacturer_name) ?? 'Unknown',
          purpose:
            ((label.purpose as string[] | undefined)?.[0]?.slice(0, 400) ??
              (label.indications_and_usage as string[] | undefined)?.[0]?.slice(0, 400)) ||
            'Not available',
          warnings: (label.warnings as string[] | undefined)?.[0]?.slice(0, 400) ?? 'Not available',
        };
      } catch {
        return {
          drugName,
          found: false,
          message: 'Could not retrieve drug information at this time.',
        };
      }
    },
  }),
};
