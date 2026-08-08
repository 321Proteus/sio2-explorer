import { OUTPUT_DIR } from "./config";
import { readdir } from "node:fs/promises";
import type { Contest } from "./types";
import path from "node:path";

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
