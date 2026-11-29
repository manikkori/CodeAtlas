import { z } from 'zod';

export const storyboardStepSchema = z
  .object({
    nodeId: z.string().trim().min(1, 'nodeId is required'),
    direction: z.enum(['request', 'response']),
    title: z.string().trim().min(1, 'step title is required').max(180),
    narration: z.string().trim().min(1, 'narration is required').max(1000),
    file: z.string().trim().min(1, 'file is required'),
    startLine: z.number().int().min(1),
    endLine: z.number().int().min(1),
  })
  .refine((step) => step.endLine >= step.startLine, {
    message: 'endLine must be >= startLine',
  });

export const storyboardSchema = z.object({
  title: z.string().trim().min(1, 'title is required').max(180),
  summary: z.string().trim().min(1, 'summary is required').max(1200),
  steps: z.array(storyboardStepSchema).min(1, 'at least 1 step is required').max(24),
});

/**
 * Validates Storyboard schema AND verifies every nodeId, file, and line range against the project.
 */
export function validateStoryboardSubmission(rawArgs, { nodeMap, fileMap }) {
  const parsed = storyboardSchema.safeParse(rawArgs);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const pathStr = issue.path?.length ? issue.path.join('.') : 'storyboard';
      return `${pathStr}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const storyboard = parsed.data;
  const errors = [];

  storyboard.steps.forEach((step, idx) => {
    if (!nodeMap.has(step.nodeId)) {
      errors.push(
        `steps[${idx}]: nodeId "${step.nodeId}" does not exist in the analyzed graph.`
      );
    }

    const fileDoc = fileMap.get(step.file);
    if (!fileDoc) {
      errors.push(
        `steps[${idx}]: file "${step.file}" does not exist in the project.`
      );
      return;
    }

    const maxLines = Math.max(1, Number(fileDoc.lineCount) || 1);
    if (step.startLine < 1 || step.endLine > maxLines) {
      errors.push(
        `steps[${idx}]: line range ${step.startLine}-${step.endLine} is out of bounds for "${step.file}" (1-${maxLines}).`
      );
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, storyboard };
}
