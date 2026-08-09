import { BASE_URL, CONTESTS } from "./config.js";
import { processContest, login, verifyAuth, fetchContests } from "./request.js"
import type { Problem } from "./types.js";
import { parseRecoveryProblemList } from "./util.js";

async function main() {
    console.log("=== SIO2 Explorer ===\n");
    console.log(`API Base URL: ${BASE_URL}`);
    console.log(`Configured contests: ${CONTESTS.join(", ")}`);

    const recoveredProblems = new Map<string, Problem[]>();

    for (let i=0;i<process.argv.length;i++) {
        const arg = process.argv[i]?.toString();
        if (arg == "--recovery") {
            try {
                const recovered = await parseRecoveryProblemList(process.argv[i+1]!.toString());
                recoveredProblems.set(recovered.contestName, recovered.problems);
            } catch (err) {
                console.error(`Invalid use of recovery options.\n
                    Usage: bun run start --recovery /path/to/rec_a --recovery /path/to/rec_b`
                );
                return;
            }
        }
    }

    if (!await login()) {
        throw new Error("Login failed");
    }

    if (!verifyAuth()) {
        console.error("\nAuthentication failed, exiting...");
        process.exit(1);
    }

    const selectedContests = (await fetchContests())
        .filter(c => CONTESTS.includes(c.id))
        .sort((a, b) => CONTESTS.indexOf(a.id) - CONTESTS.indexOf(b.id));

    for (const c of selectedContests) try {
        await processContest(c, recoveredProblems.get(c.id) ?? []);
    } catch (err) {
        console.error(err);
        if (err instanceof Error && err.cause == "ratelimit") break;
    }

}

main().catch(error => {
    console.error("Fatal error:", error);
    process.exit(1);
});