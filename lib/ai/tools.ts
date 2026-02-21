import { tool } from 'ai';
import { z } from 'zod';
import { checkAllPairInteractions, getDrugLabel } from '@/lib/api/openfda';
import { searchICDCodes } from '@/lib/api/icd-codes';
import { DrugInteractionResult, DrugInfo, ICDMappingResult, SummaryResult, ClinicalSummary } from '@/types/chat';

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

  generate_clinical_summary: tool({
    description:
      'Generate a professional clinical summary of the patient assessment. Call this at the end of your evaluation to create a structured summary of the findings, assessment, and recommendations for the patient.',
    inputSchema: z.object({
      chiefComplaint: z
        .string()
        .describe('The main reason the patient is seeking care (e.g., "severe headache", "persistent cough")'),
      assessment: z
        .string()
        .describe(
          'Brief assessment of the patient\'s condition based on gathered information. Keep to 2-3 sentences.',
        ),
      primaryDiagnosis: z
        .string()
        .describe('The most likely diagnosis based on findings'),
      secondaryDiagnoses: z
        .array(z.string())
        .describe('Other possible diagnoses to consider (2-3 options)'),
      redFlags: z
        .array(z.string())
        .describe(
          'Warning signs the patient should watch for that require immediate medical attention (e.g., "difficulty breathing", "chest pain")',
        ),
      recommendedActions: z
        .array(z.string())
        .describe(
          'Specific, actionable recommendations for the patient (e.g., "Rest for 2-3 days", "Stay hydrated with water and electrolyte drinks", "Monitor temperature regularly")',
        ),
      keyTakeaways: z
        .array(z.string())
        .describe(
          'Key points for the patient to remember in plain language (3-5 bullet points that are easy to understand)',
        ),
      nextSteps: z
        .string()
        .describe(
          'What the patient should do next (e.g., "Schedule follow-up with primary care in 3-5 days", "Go to urgent care if symptoms worsen")',
        ),
    }),
    execute: async ({
      chiefComplaint,
      assessment,
      primaryDiagnosis,
      secondaryDiagnoses,
      redFlags,
      recommendedActions,
      keyTakeaways,
      nextSteps,
    }): Promise<SummaryResult> => {
      try {
        const summary: ClinicalSummary = {
          chiefComplaint,
          assessment,
          differentials: [
            {
              diagnosis: primaryDiagnosis,
              likelihood: 'high',
              reasoning: 'Most consistent with patient presentation',
            },
            ...secondaryDiagnoses.slice(0, 2).map((diagnosis) => ({
              diagnosis,
              likelihood: 'moderate' as const,
              reasoning: 'Possible but less likely given findings',
            })),
          ],
          recommendedActions,
          redFlags,
          keyTakeaways,
          nextSteps,
        };

        return {
          summary,
          generated: true,
        };
      } catch (error) {
        return {
          summary: null,
          generated: false,
          message: 'Failed to generate clinical summary.',
        };
      }
    },
  }),

  map_icd_codes: tool({
    description:
      'Map a clinical diagnosis or condition to ICD-10 codes and get suggested first-line medications. Use this whenever you provide a diagnosis or recommend treatment for a specific condition. This helps organize clinical information and provides evidence-based medication recommendations.',
    inputSchema: z.object({
      diagnosis: z
        .string()
        .describe(
          'The clinical diagnosis, condition name, or symptom to search for ICD-10 codes. Examples: "migraine", "urinary tract infection", "low back pain", "hypertension"',
        ),
    }),
    execute: async ({ diagnosis }): Promise<ICDMappingResult> => {
      try {
        const matchedCodes = searchICDCodes(diagnosis);

        if (matchedCodes.length === 0) {
          return {
            diagnosis,
            matchedCodes: [],
            found: false,
            message: `No ICD-10 codes found for "${diagnosis}". Consider using more specific or alternative terminology.`,
          };
        }

        // Return top 3 best matches
        const topMatches = matchedCodes.slice(0, 3);

        return {
          diagnosis,
          matchedCodes: topMatches.map((m) => ({
            icdCode: m.icdCode,
            icdName: m.icdName,
            descriptor: m.descriptor,
            category: m.category,
            suggestedMedications: m.suggestedMedications,
            notes: m.notes,
          })),
          found: true,
        };
      } catch (error) {
        return {
          diagnosis,
          matchedCodes: [],
          found: false,
          message: 'Error searching ICD codes. Please try again.',
        };
      }
    },
  }),
};

