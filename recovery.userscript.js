// ==UserScript==
// @name         SIO2 Explorer ProblemList Recovery
// @namespace    http://tampermonkey.net/
// @version      2026-08-09
// @description  Attempts to recover the problem list of a faulty contest. Note that unlike fetchProblemList, this method returns problem instance (contest-scope) IDs instead of the global ones. The statement extensions are also guessed
// @author       Proteus
// @match        https://szkopul.edu.pl/c/*
// @match        https://sio2.mimuw.edu.pl/c/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=szkopul.edu.pl
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const contestName = location.href.match(/\/c\/(.*?)\//)[1];
    console.log(contestName);

    const tb = document.body.getElementsByTagName("TBODY")[0];

    const problems = [];

    if (!tb) {
        console.error("Table not found");
        return;
    }

    for (const row of tb.rows) {
        if (row.className == "problemlist-subheader") continue;
        const problem = { user_result: {} };

        problem.short_name = row.id;
        problem.full_name = row.children[1].children[0].textContent;

        // TODO: use problem id vs instance id (fetch /problems/name)
        problem.id = parseInt(row.children[4].children[0].href.match(/(\d+)(?=\/?$)/)[0]);

        // TODO: check statement format
        problem.statement_extension = ".pdf";

        const scoreTab = row.children[3].children[0];

        problem.user_result.score = (scoreTab) ? parseInt(scoreTab.children[0].textContent) : null;

        problems.push(problem);

    }

    const ftr = document.getElementById("szkopul-contact-form-open-div") ?? document.getElementsByTagName("FOOTER")[0];
    const btn = document.createElement("button");
    btn.className = "btn btn-info";
    btn.textContent = "pobierz liste zadań JSON";
    btn.style.marginLeft = "12px";

    btn.onclick = () => {
        const data = JSON.stringify(problems);
        const blob = new Blob([data], { type: "application/json" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `${contestName}_problemList.json`;
        document.body.appendChild(a);
        a.click();

        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    ftr.appendChild(btn);

})();