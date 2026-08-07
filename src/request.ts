import fetchCookie from "fetch-cookie";
import { CookieJar } from "tough-cookie";
import { BASE_URL, CONTESTS, DIRNAMES_BY_YEARS } from "./config";
import { ContestSchema, ProblemSchema, SubmissionCodeSchema, SubmissionInfoSchema,
    type Contest, type Problem, type Submission, type SubmissionInfo } from "./types";
import z from "zod";
import { generateHeadBlock, parseStatement } from "./format";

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

export async function processContest(contest: Contest) {
  
    console.log(`\nProcessing contest "${contest.name}" (ID ${contest.id})`);

    const problemList = await fetchProblemList(contest);
    console.log(`✓ Found ${problemList.length} problems`);

    var TEST_LIMIT = 100;

    let completed = 0;
    let errors = 0;
    let skips = 0;

    const updateProgress = () => process.stdout.write(
        `\r  Processing problems [${completed}/${problemList.length}] | Errors: ${errors} | Skipped: ${skips}`
    );

    const processProblem = async (problem: Problem) => {
        try {

            const [statement, submList] = await Promise.all([
                downloadProblemStatement(contest, problem),
                fetchSubmissionList(contest, problem)
            ]);

            problem.statement = statement;

            if (submList.length > 0) {
                const submission = await downloadSubmissionCode(contest, submList[0]!);                    
                const dirname = DIRNAMES_BY_YEARS ? submission.date.getFullYear() : contest.id;
                const outPath = `out/${dirname}/${problem.name}.${submission.lang}`;

                const content = generateHeadBlock(problem, contest, submission) + submission.code;
                await Bun.write(outPath, content);
            } else skips++;

        } catch (err) {
            errors++;
            if (err instanceof Error) console.error(`\n  Error during ${problem.name}:`, err.cause);
        } finally {
            completed++;
            updateProgress();
            if (completed == problemList.length) process.stdout.write("\r✓")
        }
    }

    const POOL_SIZE = 8;
    const pool: Promise<void>[] = [];

    for (const problem of problemList) {
        if (!TEST_LIMIT--) break;
        const promise = processProblem(problem).then(() => {
            pool.splice(pool.indexOf(promise), 1);
        });
        pool.push(promise);

        if (pool.length >= POOL_SIZE) await Promise.race(pool);
    }

    await Promise.all(pool);
    console.log(`\n✓ Completed contest "${contest.name}"!`);

}