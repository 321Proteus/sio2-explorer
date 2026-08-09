import { OUTPUT_DIR } from "./config";
import { readdir } from "node:fs/promises";
import { ProblemSchema, type Contest, type Problem } from "./types";
import path from "node:path";
import z from "zod";

export async function findProblem(name: string, contest: Contest): Promise<path.ParsedPath | null> {

    const dir = `${OUTPUT_DIR}/${contest.id}`;
    try {
        const entries = await readdir(dir);
        const match = entries.find(e => e.startsWith(name));
        return match ? path.parse(`${dir}/${match}`) : null;
    } catch (err) { // dir doesnt exist
        return null;
    }

}

export async function parseRecoveryProblemList(path: string): Promise<{
    contestName: string,
    problems: Problem[]
}> {

    try {
        
        const file = Bun.file(path);
        const { contest_name, problems } = await file.json();
        console.log(contest_name);
        return { contestName: contest_name, problems: z.array(ProblemSchema).parse(problems) };

    } catch (err) {
        console.error("✗ Failed to parse recovery problem list:", err);
        return { contestName: "", problems: [] };
    }

}