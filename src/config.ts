/**
 * @name Configuration for SIO2 Explorer
 * Add contest IDs you want to monitor here.
 * Contest IDs are the same as the contest name found after /c/ in the URL.
 * If COMMIT_SEPARATE_DATE is set to true, the contests should be ordered from oldest to newest.
 */
export const CONTESTS: string[] = [
  "lo8_1a_2022_23",
  "lo8_2a_2023_24",
  "xvii-tydzien-informatyki-ika",
  // "3a_2024_25", broken
  "xviii-tydzien-informatyki-ika",
  "lo8_4a_2025_26",
  "lo8_4a_matura_2026",
  "xix-tydzien-informatyki-ika",
  "do-matury-po-90",
];

/**
 * @name API Base URL
 * Input your OIOIOI interface provider, like sio2.mimuw.edu.pl or szkopul.edu.pl
 */
export const BASE_URL: string = "https://szkopul.edu.pl";

/**
 * The output directory name, relative to the repository root (where src/ and .env live)
 */
export const OUTPUT_DIR = "out";

/**
 * Whether or not to name output directories based on age of the submissions they contain.
 * If set to true, all submissions e.g. from year 2024 will land into a directory "2024".
 * If set to false, the directories will be named after the contests they belong to.
 */
export const DIRNAMES_BY_YEARS: boolean = false;

/**
 * @name Commit frequency preservation
 * When it's set to true, problems submitted within the same day will be grouped into a single commit.
 * Setting this to false will make every submission appear in its own commit.
 */
export const COMMIT_SEPARATE_DATE: boolean = true;

/**
 * Whether or not to track subsequent submissions if the later one has higher score. 
 */
export const REDOWNLOAD_RETAKES: boolean = true;

/**
 * @name Submission comment format
 * A customizable comment block written at the beginning of every saved submission.
 * 
 * Multiline comment forms (e.g. ''' in Python) are handled automatically and should NOT be included here.
 * Available placeholders:
 *  %name         ID-like, contest-scoped problem name (e.g. prm)
 *  %fullname     Descriptive problem name (e.g. "Prime numbers 2023")
 *  %id           global-scoped problem ID (e.g. 14293)
 *  %contest      Name of the contest in which the problem was posted in
 *  %author       Platform username of the API key holder
 *  %timestamp    ISO 8601 submission filing timestamp
 *  %score        SIO2 submission rating per cent
 *  %stmt         The extracted/parsed problem statement, following the set indentation if multiline
 */
export const COMMENT_FORMAT: string = `
  Task name: %fullname (%name)
  Author: %author
  Submission date: %timestamp
  Score: %score

  %stmt
`
