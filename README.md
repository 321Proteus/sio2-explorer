# sio2-explorer

A simple SIO2 contest problem and submission data aggregation utility.
Built using the [OIOIOI API docs](https://szkopul.edu.pl/api/docs).

## Features
 - Multi-threaded problem statement and submission retrieval
 - Groups problems by year or contest name
 - Supports incremental downloading, without re-querying unneeded files
 - Tracks submission history using `git add` / `commit` on the local repo
 - Generates configurable block comments documenting the submission details
 - Includes a [Tampermonkey](https://www.tampermonkey.net/) script for recovering broken problem lists (Szkopul's `3a_2024_25` historically)

## Installation and Usage
  1. Make sure [Bun](https://bun.sh/) is installed on your machine
  2. Clone the repository
  3. Run `bun install`
  4. Fill in the envars in `.env` and set up contests and other setting in `src/config.ts`
  5. Start execution by running `bun run start`

## To Do
 - Add more placeholders - plans include `%round`, `%status`, `%submcount`, `%submlimit`
 - Create a simple webserver to browse the problems and commit history

## Contributing
I wouldn't put this on GitHub if I didn't want you to contribute, no?