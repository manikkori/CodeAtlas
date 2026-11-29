import { z } from 'zod';

export const INTERVIEW_CATEGORIES = [
  'auth',
  'security',
  'data_modeling',
  'error_handling',
  'scalability',
];

export const codeRefSchema = z
  .object({
    nodeId: z.string().trim().min(1, 'nodeId is required'),
    file: z.string().trim().min(1, 'file is required'),
    startLine: z.number().int().min(1),
    endLine: z.number().int().min(1),
  })
  .refine((ref) => ref.endLine >= ref.startLine, {
    message: 'endLine must be >= startLine',
  });

export const interviewQuestionSchema = z.object({
  id: z.string().trim().min(1).max(60).optional(),
  category: z.enum(INTERVIEW_CATEGORIES),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  question: z.string().trim().min(8, 'question is too short').max(500),
  answerHint: z.string().trim().min(8, 'answerHint is too short').max(1400),
  codeRefs: z.array(codeRefSchema).min(1, 'at least 1 codeRef is required').max(4),
});

export const interviewSubmissionSchema = z.object({
  pitch60s: z.string().trim().min(20, 'pitch60s is required').max(2000),
  questions: z
    .array(interviewQuestionSchema)
    .min(1, 'at least 1 interview question is required')
    .max(12),
});

/**
 * Validates Interview questions + codeRefs strictly against analyzed graph nodes and project files.
 */
export function validateInterviewSubmission(rawArgs, { nodeMap, fileMap }) {
  const parsed = interviewSubmissionSchema.safeParse(rawArgs);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const pathStr = issue.path?.length ? issue.path.join('.') : 'interview';
      return `${pathStr}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const data = parsed.data;
  const errors = [];

  data.questions.forEach((q, qIdx) => {
    q.codeRefs.forEach((ref, rIdx) => {
      if (!nodeMap.has(ref.nodeId)) {
        errors.push(
          `questions[${qIdx}].codeRefs[${rIdx}]: nodeId "${ref.nodeId}" does not exist in graph.`
        );
      }
      const fileDoc = fileMap.get(ref.file);
      if (!fileDoc) {
        errors.push(
          `questions[${qIdx}].codeRefs[${rIdx}]: file "${ref.file}" does not exist in project.`
        );
        return;
      }
      const maxLines = Math.max(1, Number(fileDoc.lineCount) || 1);
      if (ref.startLine < 1 || ref.endLine > maxLines) {
        errors.push(
          `questions[${qIdx}].codeRefs[${rIdx}]: line range ${ref.startLine}-${ref.endLine} out of bounds for "${ref.file}" (1-${maxLines}).`
        );
      }
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const normalizedQuestions = data.questions.map((q, idx) => ({
    ...q,
    id: q.id || `q-${idx + 1}`,
  }));

  return {
    ok: true,
    interview: {
      pitch60s: data.pitch60s,
      questions: normalizedQuestions,
    },
  };
}
