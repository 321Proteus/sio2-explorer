import { Glob } from "bun";
import { OUTPUT_DIR } from "./config";
import path, { parse } from "node:path";

export async function getReadyProblems(contestId: string): Promise<string[]> {

    const output: string[] = [];
    const glob = new Glob(`**/*`);
    const subdir = path.join(OUTPUT_DIR, contestId);

    try {
        for await (const file of glob.scan(subdir))
            output.push(parse(file).name);
    } catch (err) {
        return [];
    }

    return output;        

}