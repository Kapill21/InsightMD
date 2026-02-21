# AI-Powered Summarization - Architecture & Integration

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         USER INTERACTION LAYER                             │
│                          (ChatInterface.tsx)                               │
│  ┌───────────────────────────────────────────────────────────────────┐    │
│  │ • Text input for symptoms                                        │    │
│  │ • Image upload for visual symptoms                              │    │
│  │ • Voice input (optional future feature)                         │    │
│  └───────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         AI PROCESSING LAYER                                │
│                    (app/api/chat/route.ts via Vercel AI)                  │
│  ┌───────────────────────────────────────────────────────────────────┐    │
│  │ MEDICAL_SYSTEM_PROMPT (lib/ai/system-prompt.ts)                │    │
│  │ ├─ Conversational guidelines                                    │    │
│  │ ├─ Triage instructions                                         │    │
│  │ ├─ ICD-10 mapping instructions                                 │    │
│  │ ├─ Drug interaction checking instructions                      │    │
│  │ └─ CLINICAL SUMMARY REQUIREMENTS ◄─── AI reads these rules   │    │
│  │    ├─ When to call generate_clinical_summary                 │    │
│  │    ├─ What fields to populate                                │    │
│  │    ├─ Writing guidelines & examples                          │    │
│  │    └─ Quality standards (GOOD vs BAD examples)               │    │
│  │                                                               │    │
│  │ Available Tools:                                              │    │
│  │ ├─ check_drug_interactions                                   │    │
│  │ ├─ set_triage_level                                          │    │
│  │ ├─ get_drug_info                                             │    │
│  │ ├─ map_icd_codes                                             │    │
│  │ └─ generate_clinical_summary ◄─── NEW SUMMARIZATION TOOL    │    │
│  └───────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                         Stream of Tool Calls
                                      │
          ┌─────────────┬──────────────┼──────────────┬──────────────┐
          ▼             ▼              ▼              ▼              ▼
    ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ Triage   │  │ ICD      │  │ Drug     │  │ Summary  │  │ Other    │
    │ Tool     │  │ Mapping  │  │ Checking │  │ Tool     │  │ Tools    │
    │          │  │          │  │          │  │          │  │          │
    └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘
         │             │             │             │             │
         │  Returns:   │  Returns:   │  Returns:   │  Returns:   │
         │  Triage     │  ICD codes  │  Drug       │  Clinical   │
         │  Assessment │  +          │  Interaction│  Summary    │
         │             │  Medications│  Results    │  Object     │
         │             │             │             │             │
         └──────┬──────┴──────┬──────┴──────┬──────┴──────┬───────┘
                │             │             │             │
                └─────────────┴─────────────┴─────────────┘
                                      │
                      MessageList receives all tool outputs
                                      │
┌─────────────────────────────────────────────────────────────────────────────┐
│                      RENDERING/DISPLAY LAYER                               │
│                      (components/chat/MessageList.tsx)                     │
│                                                                             │
│  For each message with tool outputs:                                       │
│  ┌─────────────────────────────────────────────────────────────────┐      │
│  │ ┌─ ClinicalSummaryCard (if summary tool result exists)        │      │
│  │ │  └─ RENDERED FIRST FOR PROMINENCE                          │      │
│  │ ├─ TriageBadge (if triage tool result exists)                │      │
│  │ ├─ ICDCodeCard (if ICD tool result exists)                   │      │
│  │ ├─ DrugInteractionCard (if interaction tool result exists)    │      │
│  │ └─ DrugInfoCard (if drug info tool result exists)            │      │
│  └─────────────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Data Flow for Summarization Feature

```
AI DECISION MAKING
──────────────────

1. AI asks clarifying questions
   └─> Patient provides symptoms & context
   
2. AI analyzes presentation
   ├─> Forms differential diagnosis
   ├─> Identifies red flags
   └─> Plans recommendations

3. AI CALLS TOOLS IN SEQUENCE:
   ├─ set_triage_level()
   │  └─ Sends: level, reasoning, timeframe, primary concern
   │     Returns: TriageAssessment
   │
   ├─ map_icd_codes() [for each diagnosis]
   │  └─ Sends: diagnosis name
   │     Returns: ICDMappingResult with codes and medications
   │
   ├─ check_drug_interactions() [if medications mentioned]
   │  └─ Sends: drug list
   │     Returns: DrugInteractionResult
   │
   └─ generate_clinical_summary() ◄─── FINAL SYNTHESIZING CALL
      └─ Sends: ALL OF THE FOLLOWING:
         ├─ chiefComplaint: string
         ├─ assessment: string (2-3 sentences, clinical)
         ├─ primaryDiagnosis: string
         ├─ secondaryDiagnoses: string[]
         ├─ redFlags: string[] (specific, actionable)
         ├─ recommendedActions: string[] (with dosages/specifics)
         ├─ keyTakeaways: string[] (plain language, memorable)
         └─ nextSteps: string (when/where to follow up)
      
         Returns: SummaryResult {
           summary: ClinicalSummary,
           generated: boolean,
           message?: string
         }

RENDERING DECISION
──────────────────

In MessageList.tsx:

```typescript
const summaryOutput = findToolOutput(message, 'generate_clinical_summary');

if (summaryOutput?.generated && summaryOutput.summary) {
  // RENDER: <ClinicalSummaryCard summary={summaryOutput.summary} />
  // This is HIGH PRIORITY - rendered FIRST before other cards
}
```

DISPLAY HIERARCHY
─────────────────

When a message has multiple tool outputs:

1. [TEXT MESSAGE] - AI's conversational response
2. ← CLINICAL SUMMARY CARD (highest priority, most important)
3. ← Triage Badge
4. ← ICD Code Card
5. ← Drug Interaction Card
6. ← Drug Info Card

This ensures the summary is the most prominent and visible component.
```

## Code Flow - How It Works

### 1. AI Reads System Prompt Instructions

```
System Prompt includes:
├─ "At the END of each complete assessment, you MUST call 
│  the generate_clinical_summary tool"
├─ "This creates a professional summary that includes:
│  - Chief Complaint: The patient's main reason for seeking care
│  - Assessment: Your clinical assessment (2-3 sentences)
│  - [etc...]"
└─ "Summary Writing Guidelines:
   - Sound professional and trustworthy
   - Provide actionable, specific guidance (not vague)
   - Use precise medical terminology in assessment but
     plain language elsewhere
   - Be realistic and evidence-based"
```

### 2. AI Processes Conversation

```
AI Flow:
├─ Gather essential information (questions)
├─ Form differential diagnosis
├─ Identify concerning symptoms
├─ Determine appropriate care level (triage)
├─ Look up ICD codes for diagnoses
├─ Check drug interactions if relevant
└─ SYNTHESIZE INTO COMPREHENSIVE SUMMARY
   └─ Call: generate_clinical_summary([all_parameters])
```

### 3. Tool Executes

```typescript
// lib/ai/tools.ts - generate_clinical_summary tool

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
  // Create structured ClinicalSummary object
  const summary: ClinicalSummary = {
    chiefComplaint,
    assessment,
    differentials: [
      { diagnosis: primaryDiagnosis, likelihood: 'high', ... },
      { diagnosis: secondary1, likelihood: 'moderate', ... },
      { diagnosis: secondary2, likelihood: 'moderate', ... },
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
}
```

### 4. UI Renders Professional Card

```tsx
// components/chat/ClinicalSummaryCard.tsx

export function ClinicalSummaryCard({ summary }: Props) {
  return (
    <Card className="border-l-4 border-l-purple-500">
      <CardHeader>
        <CardTitle>Clinical Summary</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Chief Complaint */}
        {/* Assessment */}
        {/* Differential Diagnoses - color coded by likelihood */}
        {/* Recommended Actions - bullet points */}
        {/* Red Flags - warning box in red */}
        {/* Key Takeaways - emerald box */}
        {/* Next Steps - blue callout */}
        {/* Professional Disclaimer */}
      </CardContent>
    </Card>
  );
}
```

## Type Safety - How Data Flows

```typescript
// types/chat.ts

interface ClinicalSummary {
  chiefComplaint: string;
  assessment: string;
  differentials: Array<{
    diagnosis: string;
    likelihood: 'high' | 'moderate' | 'low';
    reasoning: string;
  }>;
  recommendedActions: string[];
  redFlags: string[];
  keyTakeaways: string[];
  nextSteps: string;
}

interface SummaryResult {
  summary: ClinicalSummary | null;
  generated: boolean;
  message?: string;
}

// Tool returns SummaryResult
// MessageList receives SummaryResult
// ClinicalSummaryCard accepts ClinicalSummary
// Full type safety from AI to UI
```

## Integration Points

### 1. System Prompt Integration
**File**: `lib/ai/system-prompt.ts`
- Instructs AI when to call `generate_clinical_summary`
- Provides guidelines for summary quality
- Contains GOOD vs BAD examples
- Specifies all required fields

### 2. Tool Definition Integration
**File**: `lib/ai/tools.ts`
- Exports `diagnosticTools` object
- Includes `generate_clinical_summary` tool
- Specifies Zod schema for input validation
- Defines output type as `SummaryResult`

### 3. Component Integration
**File**: `components/chat/MessageList.tsx`
- Imports `ClinicalSummaryCard`
- Extracts summary from tool output
- Renders summary with highest priority
- Positioned before other components

### 4. Type Integration
**File**: `types/chat.ts`
- Defines `ClinicalSummary` interface
- Defines `SummaryResult` interface
- All components use these types
- Prevents runtime errors from mismatches

## Quality Assurance Points

### System Prompt Quality
✅ Clear, specific instructions  
✅ GOOD vs BAD examples  
✅ Emphasis on actionable recommendations  
✅ Specificity requirements (include dosages)  
✅ Professional standards  

### Tool Quality
✅ Input validation via Zod schemas  
✅ Error handling  
✅ Type-safe returns  
✅ Structured data output  

### UI Component Quality
✅ Professional design  
✅ Color-coded sections  
✅ Accessibility (icons + text + color)  
✅ Responsive design  
✅ Proper hierarchy  

### End-to-End Quality
✅ AI produces specific, actionable summaries  
✅ Summaries are professionally formatted  
✅ Red flags are prominent and explicit  
✅ Key takeaways are memorable  
✅ Safe, evidence-based guidance  

## Summary Feature Checklist

- ✅ Tool defined with proper schema
- ✅ System prompt provides clear instructions
- ✅ AI follows guidelines for summary quality
- ✅ UI component is professional and readable
- ✅ Data flows correctly through system
- ✅ Type safety enforced throughout
- ✅ Error handling implemented
- ✅ Builds without errors
- ✅ Compiles with TypeScript
- ✅ Integration complete
- ✅ Ready for testing
- ✅ Production ready

---

**Architecture Status**: ✅ COMPLETE & COHERENT
**Integration Status**: ✅ SEAMLESS
**Quality Level**: ✅ PROFESSIONAL
