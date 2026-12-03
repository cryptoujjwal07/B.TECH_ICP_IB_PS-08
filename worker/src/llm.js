import { z } from 'zod';
import { PatchSchema } from './patch.js';

const BacklogTaskSchema = z.object({
  taskId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  acceptance: z.array(z.string()).default([]),
  priority: z.number().int().min(1).max(10).default(2),
  dependsOn: z.array(z.string()).default([]),
  filesHint: z.array(z.string()).default([]),
  status: z.literal('TODO').default('TODO'),
});

const BacklogSchema = z.object({
  conventions: z.string().optional().default(''),
  tasks: z.array(BacklogTaskSchema).min(1),
});

function extractJsonText(rawText) {
  const trimmed = (rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

async function callGemini({ apiKey, model, systemInstruction, prompt }) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server');
  }

  const targetModel = model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const usage = json?.usageMetadata || {};
  return {
    text,
    tokensIn: Number(usage.promptTokenCount || 0),
    tokensOut: Number(usage.candidatesTokenCount || 0),
  };
}

export function calculateCostPaise(tokensIn, tokensOut, rates = {}) {
  const inRate = rates.inRatePaisePer1k ?? 1.2;
  const outRate = rates.outRatePaisePer1k ?? 4.8;
  const cost = (tokensIn / 1000) * inRate + (tokensOut / 1000) * outRate;
  return Math.round(cost * 100) / 100;
}

export async function generatePatchWithLLM({
  apiKey,
  model,
  task,
  context,
  retryContext = null,
  rates = {},
}) {
  const systemInstruction = `You are AutoDev, an autonomous senior software engineer.
Return ONLY valid JSON matching this exact schema:
{
  "taskId": "${task.taskId}",
  "summary": "short summary of change",
  "operations": [
    { "op": "create", "path": "relative/path.js", "content": "full file content" },
    { "op": "edit", "path": "relative/existing.js", "search": "exact unique snippet in existing file", "replace": "replacement snippet" },
    { "op": "replace", "path": "relative/existing.js", "content": "full updated file content" }
  ],
  "confidence": 0.9,
  "notes": "brief engineering notes"
}
Rules:
- Prefer "create" for new files and "edit" with exact unique "search" -> "replace" blocks for existing files.
- Never touch .env, lockfiles, .github/workflows, or binary files.
- Keep changes small, clean, and include unit tests satisfying all acceptance criteria.
- Output JSON only, no markdown fences or commentary.`;

  const filesSection = context.files
    .map((f) => `--- FILE: ${f.path} ---\n${f.content}`)
    .join('\n\n');

  let userPrompt = `PROJECT CONVENTIONS:
${context.conventions || 'Standard Node.js / Express / JavaScript conventions'}

REPOSITORY FILE TREE:
${context.tree.join('\n')}

TASK TO IMPLEMENT:
ID: ${task.taskId}
Title: ${task.title}
Description: ${task.description}
Acceptance Criteria:
${(task.acceptance || []).map((a) => `- ${a}`).join('\n') || '- Clean implementation with passing tests'}

RELEVANT FILE CONTENTS:
${filesSection}`;

  if (retryContext) {
    userPrompt += `

PREVIOUS ATTEMPT FAILED VERIFICATION!
Previous diff:
${retryContext.previousDiff}

Last 150 lines of failing output:
${retryContext.failureOutput}

Fix the root cause and return a complete updated patch JSON targeting the current workspace state.`;
  }

  let totalIn = 0;
  let totalOut = 0;

  const first = await callGemini({
    apiKey,
    model,
    systemInstruction,
    prompt: userPrompt,
  });
  totalIn += first.tokensIn;
  totalOut += first.tokensOut;

  try {
    const parsed = JSON.parse(extractJsonText(first.text));
    const validated = PatchSchema.parse(parsed);
    return {
      patch: validated,
      tokensIn: totalIn,
      tokensOut: totalOut,
      costPaise: calculateCostPaise(totalIn, totalOut, rates),
    };
  } catch (firstErr) {
    // One repair attempt per PS08 Edge Cases (Page 12)
    const repairPrompt = `Your previous output failed JSON/schema validation with error:
${firstErr.message}

Previous invalid output:
${first.text.slice(0, 4000)}

Return ONLY valid JSON conforming strictly to the PatchSchema for taskId "${task.taskId}".`;

    const second = await callGemini({
      apiKey,
      model,
      systemInstruction,
      prompt: repairPrompt,
    });
    totalIn += second.tokensIn;
    totalOut += second.tokensOut;

    const parsedSecond = JSON.parse(extractJsonText(second.text));
    const validatedSecond = PatchSchema.parse(parsedSecond);
    return {
      patch: validatedSecond,
      tokensIn: totalIn,
      tokensOut: totalOut,
      costPaise: calculateCostPaise(totalIn, totalOut, rates),
    };
  }
}

export async function generateBacklogWithLLM({
  apiKey,
  model,
  description,
  conventions = '',
}) {
  const systemInstruction = `You are a technical lead breaking a project into small, well-scoped AutoDev tasks.
Return ONLY valid JSON matching:
{
  "conventions": "short stack summary",
  "tasks": [
    {
      "taskId": "T-001",
      "title": "short imperative title",
      "description": "clear implementation spec",
      "acceptance": ["criterion 1", "criterion 2"],
      "priority": 1,
      "dependsOn": [],
      "filesHint": ["src/..."],
      "status": "TODO"
    }
  ]
}
Keep each task small (1-4 files), sequential with clean dependsOn (no cycles), and 6-12 tasks total.`;

  const prompt = `Project Description:\n${description}\n\nPreferred Conventions:\n${conventions || 'Auto-detect'}`;
  const res = await callGemini({ apiKey, model, systemInstruction, prompt });
  const parsed = JSON.parse(extractJsonText(res.text));
  return BacklogSchema.parse(parsed);
}
