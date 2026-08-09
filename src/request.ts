import fetchCookie from "fetch-cookie";
import { CookieJar } from "tough-cookie";
import { BASE_URL, COMMIT_SEPARATE_DATE, DIRNAMES_BY_YEARS, OUTPUT_DIR, REDOWNLOAD_RETAKES } from "./config";
import { ContestSchema, ProblemSchema, SubmissionCodeSchema, SubmissionInfoSchema,
    type Contest, type Problem, type Submission, type SubmissionInfo, type CommitData } from "./types";
import z from "zod";
import { generateHeadBlock, parseHeadBlock, parseStatement } from "./format";
import { $ } from "bun";
import { findProblem } from "./util";

const jar = new CookieJar();

/**
 * Performs a cookie-based session fetch.
 */
const cookieFetch = fetchCookie(fetch, jar);

/**
 * Starts OIOIOI user session.
 * @throws If the request fails to acquire the CSRF token
 * @throws If login credentials are not provided
 * @returns whether successful.
 */
export async function login(): Promise<boolean> {

    const loginPage = await cookieFetch(`${BASE_URL}/login/`);
    const csrf = jar.getCookiesSync(BASE_URL).find(c => c.key === "csrftoken")?.value;

    if (!csrf) throw new Error("csrftoken cookie not found");
    // console.log("Request status:", loginPage.status, loginPage.statusText, csrf);

    if (!process.env.SIO2_USERNAME || !process.env.SIO2_PASSWORD)
        throw new Error("OIOIOI credentials not found. Fill them in .env");

    const res = await cookieFetch(`${BASE_URL}/login/`, {
        method: "POST",
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Referer': `${BASE_URL}/login`,
            'Origin': BASE_URL,
            'X-CSRFToken': csrf
        },
        body: new URLSearchParams({
            "login_view-current_step": "auth",
            "auth-username": process.env.SIO2_USERNAME,
            "auth-password": process.env.SIO2_PASSWORD,
            csrfmiddlewaretoken: csrf 
        }),
        maxRedirect: 5
    });

    return res.status === 200;

}

/**
 * Performs a generic SIO2 API request.
 * @param path the relative request endpoint
 * @throws If the API key is not provided
 * @returns the API fetch promise.
 */
function apiFetch(path: string) {

    if (!process.env.SIO2_API_KEY) throw new Error("API Key not found. Add it to .env");

    return fetch(`${BASE_URL}/api${path}`, {
        headers: {
            "Authorization": `Token ${process.env.SIO2_API_KEY}`,
            "Accept": "application/json"
        }
    });
}

/**
 * Checks the API connection.
 * @returns Whether successful
 */
export async function verifyAuth() {
    const res = await apiFetch("/auth_ping");
    if (res.ok) {
        console.log("✓ Authentication verified:", await res.text());
        return true;
    } else {
        if (res.status == 403)
            console.error("✗ Authentication failed: Invalid API key or insufficient permissions");
        else
            console.error("✗ Authentication failed:", res.statusText, `(code ${res.status})`);
        return false;
    }
}

/**
 * Fetch all user-available contests' data
 * @throws If apiFetch receives an error response status
 * @returns A list of `Contest` objects.
 */
export async function fetchContests(): Promise<Contest[]> {
    const res = await apiFetch(`/contest_list`);
    if (res.ok) {
        const json = await res.json();
        const all = z.array(ContestSchema).parse(json);
        return all;
    } else {
        throw new Error(`Failed to fetch contest list, proceeding with empty names`);
    }
}

/**
 * Fetch problem list for the given contest ID.
 * @param contest the contest to find problem list for
 * @throws If `apiFetch` receives an error response status
 * @returns a chronologically-ordered list of `Problem` objects
 */
async function fetchProblemList(contest: Contest): Promise<Problem[]> {
    const res = await apiFetch(`/c/${contest.id}/problem_list`);
    if (res.ok) {
        const json = await res.json()
        return z.array(ProblemSchema).parse(json);
    } else {
        throw new Error(`Failed to fetch problem list: ${res.statusText} (code ${res.status})`, { cause: res.status });
    }
}

/**
 * Fetch submission list for the given problem
 * @param contest the problem's contest
 * @param problem the problem to get submissions for
 * @throws If `apiFetch` receives an error response status
 * @returns a chronologically-ordered list of `SubmissionInfo` objects
 */
async function fetchSubmissionList(contest: Contest, problem: Problem): Promise<SubmissionInfo[]> {
    const res = await apiFetch(`/c/${contest.id}/problem_submission_list/${problem.name}`);
    if (res.ok) {
        const json = (await res.json()) as { submissions: unknown };
        return z.array(SubmissionInfoSchema).parse(json.submissions);
    } else {
        throw new Error(`Failed to fetch submission list for task ${problem.name} ("${problem.full_name}"):
            ${res.statusText} (code ${res.status})`, { cause: res.status }
        );
    }
}

/**
 * Download the code for the specified submission and return the complete object.
 * @param contest the contest the submission was posted in
 * @param submission the submission info 
 * @returns the merged `Submission` object.
 */
async function downloadSubmissionCode(contest: Contest, info: SubmissionInfo): Promise<Submission> {
    const res = await apiFetch(`/c/${contest.id}/problem_submission_code/${info.id}`);
    if (res.ok) {
        const json = await res.json();
        const code = SubmissionCodeSchema.parse(json);
        return { ...info, ...code };
    } else {
        throw new Error(`Failed to fetch code for submission #${info.id}:
            ${res.statusText} (code ${res.status})`, { cause: res.status }
        );
    }
}

/**
 * Load a statement for the given problem as file and parse its text content
 * @param contest the problem's contest
 * @param problem the problem to get statement for
 * @throws If `apiFetch` receives an error response status
 * @returns The extracted/parsed problem statement
 */
async function downloadProblemStatement(contest: Contest, problem: Problem): Promise<string> {

    const path = `${BASE_URL}/c/${contest.id}/p/${problem.name}`;
    const res = await cookieFetch(path);

    if (res.ok) {
        const buffer = await res.arrayBuffer();
        return parseStatement(buffer, problem);
    } else {
        throw new Error(`Failed to fetch statement for task ${problem.name} ("${problem.full_name}"):
            ${res.statusText} (code ${res.status})`, { cause: res.status }
        );
    }

}

let commitCounter = 0;

async function commitBuffer(buffer: CommitData[]) {
    if (!buffer.length) return;

    const isoDate = buffer[0]!.timestamp.toISOString();
    const names = buffer.map(b => b.name).join(", ");
    const paths = buffer.map(b => b.path);

    // console.log(names, paths);

    await $`git add ${paths}`.quiet();
    await $`git commit -m ${`Added ${names}`}`.env({
        ...process.env,
        GIT_AUTHOR_DATE: isoDate,
        GIT_COMMITTER_DATE: isoDate,
    }).quiet();

    commitCounter++;

}

export async function processContest(contest: Contest, recoveredProblems: Problem[]) {
  
    console.log(`\nProcessing contest "${contest.name}" (ID ${contest.id})`);

    commitCounter = 0;
    let commitBufferList: CommitData[] = [];
    let currentDay = "";

    let problemList: Problem[] = [];

    try {
        problemList = await fetchProblemList(contest);
    } catch(err) {
        if (recoveredProblems.length) {
            console.log("  Error while fetching problem list, falling back to recovery");
            problemList = recoveredProblems;
        } else return;
    }

    console.log(`✓ Found ${problemList.length} problems`);
    const originalSize = problemList.length;

    const filtered: Problem[] = [];

    for (const p of problemList) {
        
        const path = await findProblem(p.name, contest);

        if (!path) {
            filtered.push(p);
            continue;
        }

        const file = Bun.file(`${path.dir}/${path.base}`);

        if (REDOWNLOAD_RETAKES && parseHeadBlock(await file.text(), path.ext).score < (p.score ?? 0)) 
            filtered.push(p);
    }

    const filteredSize = filtered.length;

    if (filteredSize != originalSize)
        console.log(`  Skipping ${originalSize-filteredSize} already present or unanswered problems`);

    problemList = filtered;
    // var TEST_LIMIT = 5;

    let completed = 0;
    let errors = 0;
    let skips = 0;

    const updateProgress = () => process.stdout.write(
        `\r  Processing problems [${completed}/${problemList.length}] | Errors: ${errors} | Skipped: ${skips}`
    );

    const processProblem = async (problem: Problem): Promise<CommitData | undefined> => {
        try {

            const [statement, submList] = await Promise.all([
                downloadProblemStatement(contest, problem),
                fetchSubmissionList(contest, problem)
            ]);

            problem.statement = statement;

            if (submList.length > 0) {
                const submission = await downloadSubmissionCode(contest, submList[0]!);                    
                const dirname = DIRNAMES_BY_YEARS ? submission.date.getFullYear() : contest.id;
                const outPath = `${OUTPUT_DIR}/${dirname}/${problem.name}.${submission.lang}`;

                const content = generateHeadBlock(problem, contest, submission) + submission.code;
                await Bun.write(outPath, content);

                return {
                    name: problem.name,
                    path: outPath,
                    timestamp: submission.date
                };

            } else skips++;

        } catch (err) {
            errors++;
            if (err instanceof Error) {
                console.error(`\n✗ Error during ${problem.name}:`, err.cause);
                if (err.cause == 429) {
                    throw new Error("Rate limit exceeded, stopping. Try again in a few hours", { cause: "ratelimit" });
                }
            }
        } finally {
            completed++;
            updateProgress();
            if (completed == problemList.length) process.stdout.write("\r✓")
        }
    }

    const POOL_SIZE = 8;
    const tasks: Promise<CommitData | undefined>[] = [];
    const pool: Promise<void>[] = [];

    for (const problem of problemList) {

        // if (TEST_LIMIT-- <= 0) break;
        const task = processProblem(problem);
        tasks.push(task);

        const worker = task.then(() => {
            pool.splice(pool.indexOf(worker), 1);
        });
        pool.push(worker);

        if (pool.length >= POOL_SIZE) await Promise.race(pool);
    }

    const all = await Promise.all(tasks);
    const valid = all.filter((res): res is CommitData => res !== undefined);
    valid.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    console.log("  Regenerating commit history");

    for (const item of valid) {

        if (!COMMIT_SEPARATE_DATE) {
            await commitBuffer([item]);
            continue;
        }

        const day = item.timestamp.toISOString().split("T")[0]!;
        if (currentDay !== "" && day != currentDay) {
            await commitBuffer(commitBufferList);
            commitBufferList = [];
        }

        commitBufferList.push(item);
        currentDay = day;

    }

    if (COMMIT_SEPARATE_DATE && commitBufferList.length > 0) {
        await commitBuffer(commitBufferList);
    }

    console.log(`\n✓ Completed contest "${contest.name}" with ${completed-errors-skips} files archived and ${commitCounter} commits tracked!`);

}