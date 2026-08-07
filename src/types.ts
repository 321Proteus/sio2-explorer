import z from "zod"

export const ContestSchema = z.object({
    id: z.string(),
    name: z.string()
});

export type Contest = z.infer<typeof ContestSchema>;

export const ProblemSchema = z.object({

    id: z.number(),
    short_name: z.string(),
    full_name: z.string(),
    user_result: z.object({
        score: z.coerce.number().nullable(),
    }),
    statement_extension: z.string()

}).transform(data => ({

    id: data.id,
    name: data.short_name,
    full_name: data.full_name,
    score: data.user_result.score,
    statement: null as string | null,
    statement_format: data.statement_extension

}));

export type Problem = z.infer<typeof ProblemSchema>;

export const SubmissionCodeSchema = z.object({
    lang: z.string(),
    code: z.string()
});

export const SubmissionInfoSchema = z.object({
    id: z.number(),
    date: z.string().transform(v => new Date(v)),
    score: z.number().nullable(),
    status: z.string()
});

export const FullSubmissionSchema = SubmissionInfoSchema.extend(SubmissionCodeSchema.shape);

export type SubmissionCode  = z.infer<typeof SubmissionCodeSchema>;
export type SubmissionInfo  = z.infer<typeof SubmissionInfoSchema>;
export type Submission      = z.infer<typeof FullSubmissionSchema>;

export type CommitData = {
    name: string;
    path: string;
    timestamp: Date;
};