import * as cheerio from "cheerio";
import { COMMENT_FORMAT } from "./config";
import type { Contest, Problem, Submission } from "./types";
import { PDFParse } from "pdf-parse";
import { VerbosityLevel } from "pdfjs-dist";

/**
 * Extracts text from the statement file buffer
 * @param buffer the `ArrayBuffer` containing the file
 * @param problem the problem for which the statement is being loaded
 * @returns the parsed statement.
 */
export async function parseStatement(buffer: ArrayBuffer, problem: Problem): Promise<string> {

    // Bun.write(`${problem.name}${problem.statement_format}`, buffer);
    switch (problem.statement_format) {

        case ".pdf": {
            const parser = new PDFParse({ data: buffer, verbosity: VerbosityLevel.ERRORS });
            return (await parser.getText({ pageJoiner: "" })).text;
        }
        case ".zip": {
            const html = new TextDecoder().decode(buffer);
            const $ = cheerio.load(html);
            const content = $("body > div > div.container-fluid.body > div > section > div");

            const result: string[] = [];
            content.children().each((_, el) => {
                const text = $(el).text().trim();
                if (text.length > 0) result.push(text);
            });
            return result.join('\n').replace(/^[ \t]+/gm, "").trim();
        }
        default: {
            console.warn(`  Warning: Statement for task ${problem.name} is in an unsupported format, returning empty string`);
            return "";
        }
    }

}

function getMultilineComment(lang: string, open: boolean): string {
    switch (lang) {
        case "c":
        case "cc":
        case "rs":
        case "cpp": return (open ? "/*" : "*/");
        case "pas": return (open ? "(*" : "*)");
        case "py":  return "'''";
        default: return "";
    }
}

const indent = (text: string = "", spaces = 2) =>
    text.split('\n').map(line => ' '.repeat(spaces) + line).join('\n');

/**
 * Generate a customized comment block written into the submission file.
 * @param problem problem info (for placeholders) 
 * @param contest contest info (for placeholders)
 * @param submission submission info (for placeholders)
 * @returns Complete headblock comment
 */
export function generateHeadBlock(problem: Problem, contest: Contest, submission: Submission) {

    const placeholders = new Map<string, any>([
        ["%name", problem.name],
        ["%fullname", problem.full_name],
        ["%id", problem.id],
        ["%contest", contest.name],
        ["%author", process.env.SIO2_USERNAME ?? "Unknown"],
        ["%timestamp", submission.date.toISOString()],
        ["%score", submission.score],
        ["%stmt", problem.statement ?? "".trimEnd()]
    ]);

    let fmt = COMMENT_FORMAT;

    // %stmt special case for indent
    let stmtIndex = fmt.indexOf("%stmt");
    let stmtIndent = "";
    while (fmt[--stmtIndex] !== '\n') stmtIndent += fmt[stmtIndex];

    placeholders.set("%stmt", (placeholders.get("%stmt") as string)
        .split('\n')
        .map(line => stmtIndent+ line)
        .join('\n')
        .trim()
    );

    placeholders.forEach((v, k) => fmt = fmt.replaceAll(k, String(v)));

    var out = "";

    out += getMultilineComment(submission.lang, true);
    out += fmt;
    out += getMultilineComment(submission.lang, false);
    out += "\n\n";

    return out;

}

/**
 * Parse a generated comment block back into structured data. Used to verify subsequent submissions
 * When REDOWNLOAD_RETAKES is set to true in the config.
 * @param text The complete source code containing the comment block
 * @param lang Programming language identifier
 * @returns Parsed data from the comment block
 * @throws If format doesn't match expected structure (e.g. format update)
 */
export function parseHeadBlock(text: string, lang: string): {
    name: string;
    timestamp: string;
    score: number;
} {

    const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const pattern = escapeRegex(COMMENT_FORMAT)
        .replace(/\r\n|\r|\n/g, '\\s*\\n\\s*')
        .replace('%fullname', '[^\\n]+') 
        .replace('%author', '[^\\n]+')
        .replace('%stmt', '[\\s\\S]*')
        .replace("%name", "(?<name>.+)")
        .replace("%timestamp", "(?<timestamp>.+)")
        .replace("%score", "(?<score>.+)");
    const parseRegex = new RegExp(pattern);
    const pm = text.match(parseRegex);

    if (!pm || !pm.groups || !pm.groups.name || !pm.groups.timestamp || !pm.groups.score)
        throw new Error("Comment format does not match expected structure");

    return {
        name: pm.groups.name.trim(),
        timestamp: pm.groups.timestamp.trim(),
        score: parseInt(pm.groups.score.trim())
    };
}