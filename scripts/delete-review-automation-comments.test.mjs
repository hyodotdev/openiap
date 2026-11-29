import assert from "node:assert/strict";
import test from "node:test";

import {
  hideEmptyBotReviews,
  isAutomationNoise,
  isEmptyBotReview,
  listNoise,
  listReviews,
  parsePage,
  sweep,
} from "./delete-review-automation-comments.mjs";

const comment = (over = {}) => ({
  id: 1,
  body: "hello",
  user: { login: "hyochan" },
  ...over,
});
const bot = (over = {}) =>
  comment({ user: { login: "coderabbitai[bot]" }, ...over });
const page = (comments) => JSON.stringify(comments);

for (const body of ["@coderabbitai review @gitdog review", "@coderabbitai review"]) {
  test(`the exact trigger is noise: ${JSON.stringify(body)}`, () => {
    assert.equal(isAutomationNoise(comment({ body })), true);
  });
}

for (const body of [
  "@coderabbitai review\n",
  "@gitdog review",
  "@coderabbitai review @gitdog review please",
  "@coderabbitai review please",
  "please @coderabbitai review",
  "@coderabbitai",
  "@coderabbitai full review",
]) {
  test(`a near-trigger is kept: ${JSON.stringify(body)}`, () => {
    assert.equal(isAutomationNoise(comment({ body })), false);
  });
}

const gitdog = (body) => comment({ user: { login: "gitdogai[bot]" }, body });

for (const body of [
  "**A review is already running.** Comment `@gitdogai review` again once it is posted.",
  "**Review not started**\n\nGitdog reviews open pull requests that are ready for review.",
  "**Review cancelled** for 59f54d392dd339432e3efb2364a43f99084e6e3c\n\nThe pull request changed.",
]) {
  test(`a Gitdog notice that no review ran is noise: ${JSON.stringify(body.slice(0, 30))}`, () => {
    assert.equal(isAutomationNoise(gitdog(body)), true);
  });
}

test("any other Gitdog comment is kept", () => {
  assert.equal(isAutomationNoise(gitdog("**Review failed** on `src/a.ts`: see the findings below.")), false);
});

test("a Gitdog notice quoted by a person is kept", () => {
  assert.equal(isAutomationNoise(comment({ body: "**Review not started**" })), false);
});

test("a bot command invocation reply is noise", () => {
  assert.equal(
    isAutomationNoise(
      bot({ body: "Action performed: review triggered\n<!-- CodeRabbit review command invocation -->" }),
    ),
    true,
  );
});

for (const body of [
  "Review skipped — too many files (file1.ts, file2.ts, ...)",
  "review was skipped because the diff exceeded the file limit",
  "Review unavailable: quota exhausted, unable to review this PR",
  "Review limit reached for this pull request",
]) {
  test(`a terminal bot notice is noise: ${JSON.stringify(body.slice(0, 40))}`, () => {
    assert.equal(isAutomationNoise(bot({ body })), true);
  }
  );
}

for (const [name, body] of [
  ["an invocation reply carrying findings", "CodeRabbit review command invocation\nanalysis chain: ...\nActionable comments posted: 1"],
  ["a reply that ran a script", "CodeRabbit review command invocation\nscript executed successfully"],
  ["a walkthrough", "## Walkthrough\n\n### Review skipped for docs-only files"],
  ["a fingerprinted summary", "<!-- cr-summary -->\n## Summary by CodeRabbit\nAll checks pass."],
  ["a plain bot summary", "## Summary by CodeRabbit\n\nNo actionable feedback."],
]) {
  test(`substantive bot content is kept: ${name}`, () => {
    assert.equal(isAutomationNoise(bot({ body })), false);
  });
}

test("human discussion mentioning the bot is kept", () => {
  assert.equal(
    isAutomationNoise(comment({ body: "@coderabbitai review missed this file, checking manually" })),
    false,
  );
});

test("comments without a string body are kept", () => {
  assert.equal(isAutomationNoise(comment({ body: null })), false);
  assert.equal(isAutomationNoise(comment({ body: undefined })), false);
  assert.equal(isAutomationNoise(null), false);
  assert.equal(isAutomationNoise(bot({ body: undefined })), false);
});

test("a well-formed page parses", () => {
  const comments = parsePage(page([comment()]));
  assert.equal(comments.length, 1);
});

for (const [name, body] of [
  ["a non-JSON body", "not json"],
  ["an errors-only body", JSON.stringify({ message: "Not Found" })],
  ["a null entry", page([null])],
  ["an entry with no id", page([comment({ id: undefined })])],
  ["an entry with a string id", page([comment({ id: "1" })])],
]) {
  test(`${name} is refused, not treated as the end of the list`, () => {
    assert.throws(() => parsePage(body));
  });
}

test("listing collects noise across pages and stops on a short page", () => {
  const trigger = comment({ id: 11, body: "@coderabbitai review" });
  const filler = Array.from({ length: 100 }, (_, index) =>
    comment({ id: 100 + index }),
  );
  const calls = [];
  const fetch = (pr, pageNumber) => {
    calls.push([pr, pageNumber]);
    if (pageNumber === 1) return page([trigger, ...filler.slice(0, 99)]);
    return page([comment({ id: 200, body: "@coderabbitai review" })]);
  };
  const matched = listNoise(488, { fetch });
  assert.deepEqual(
    matched.map((entry) => entry.id),
    [11, 200],
  );
  assert.deepEqual(calls, [
    [488, 1],
    [488, 2],
  ]);
});

test("listing refuses to page forever", () => {
  const full = page(Array.from({ length: 100 }, (_, index) => comment({ id: index })));
  assert.throws(() => listNoise(488, { fetch: () => full }), /partial sweep/);
});

test("a dry-run sweep lists matches without deleting", () => {
  const removed = [];
  const fetch = () => page([comment({ id: 11, body: "@coderabbitai review" }), comment({ id: 12 })]);
  const count = sweep(488, {
    dryRun: true,
    fetch,
    remove: (id) => removed.push(id),
  });
  assert.equal(count, 1);
  assert.deepEqual(removed, []);
});

test("a sweep deletes every match and reports the count", () => {
  const removed = [];
  const fetch = () =>
    page([
      comment({ id: 11, body: "@coderabbitai review" }),
      bot({ id: 12, body: "Review skipped — too many files" }),
      comment({ id: 13 }),
    ]);
  const count = sweep(488, { fetch, remove: (id) => removed.push(id) });
  assert.equal(count, 2);
  assert.deepEqual(removed, [11, 12]);
});

test("a failed deletion names the comment and aborts", () => {
  const fetch = () => page([comment({ id: 11, body: "@coderabbitai review" })]);
  assert.throws(
    () =>
      sweep(488, {
        fetch,
        remove: () => {
          throw new Error("boom");
        },
      }),
    /deletion of comment 11 failed/,
  );
});

const review = (over = {}) => ({
  id: "PRR_1",
  isMinimized: false,
  author: { login: "gitdogbot" },
  body: "Gitdog found no supported defects in `c1c2533dfe2c`. Reviewed the 8 files affected since `167967cd1b33`.",
  comments: { totalCount: 0 },
  ...over,
});

for (const [name, over] of [
  ["Gitdog with no defects", {}],
  ["Gitdog that could not review", { body: "Gitdog could not review the 5 changed files in `10fa44a6f082`." }],
  [
    "the Gitdog app with no issues",
    {
      author: { login: "gitdogai" },
      body: "**No issues found** in f56acbdfb9d13da19c906eb30dbc806aee6f08fd\n\nReviewed the 1 file changed since 9d4c4740db444b0cb5ddf1a5389b00f4eb472dc8.",
    },
  ],
  [
    "Copilot out of quota",
    {
      author: { login: "copilot-pull-request-reviewer" },
      body: "Copilot was unable to review this pull request because the user who requested the review has insufficient remaining quota.",
    },
  ],
]) {
  test(`an empty bot review is hidden: ${name}`, () => {
    assert.equal(isEmptyBotReview(review(over)), true);
  });
}

for (const [name, over] of [
  ["a review with inline comments", { comments: { totalCount: 1 } }],
  ["an already hidden review", { isMinimized: true }],
  ["a Gitdog review with findings", { body: "Gitdog found 2 defects in `c1c2533dfe2c`." }],
  [
    "a Gitdog app review with findings",
    { author: { login: "gitdogai" }, body: "**2 issues found** in f56acbdfb9d13da19c906eb30dbc806aee6f08fd" },
  ],
  ["the same words from a person", { author: { login: "hyochan" } }],
  ["a CodeRabbit review", { author: { login: "coderabbitai" }, body: "**Actionable comments posted: 1**" }],
  ["a review with no body", { body: undefined }],
]) {
  test(`a review is kept: ${name}`, () => {
    assert.equal(isEmptyBotReview(review(over)), false);
  });
}

test("hiding touches only empty bot reviews and honours a dry run", () => {
  const reviews = [review({ id: "A" }), review({ id: "B", comments: { totalCount: 2 } })];
  const hidden = [];
  assert.equal(hideEmptyBotReviews(618, { dryRun: true, fetch: () => reviews, hide: (id) => hidden.push(id) }), 1);
  assert.deepEqual(hidden, []);
  assert.equal(hideEmptyBotReviews(618, { fetch: () => reviews, hide: (id) => hidden.push(id) }), 1);
  assert.deepEqual(hidden, ["A"]);
});

test("a failed hide names the review and aborts", () => {
  assert.throws(
    () =>
      hideEmptyBotReviews(618, {
        fetch: () => [review({ id: "A" })],
        hide: () => {
          throw new Error("boom");
        },
      }),
    /hiding review A failed/,
  );
});

const reviewPage = (nodes, next) =>
  JSON.stringify({
    data: {
      repository: {
        pullRequest: {
          reviews: { pageInfo: { hasNextPage: Boolean(next), endCursor: next ?? null }, nodes },
        },
      },
    },
  });

test("reviews are listed across pages by cursor", () => {
  const calls = [];
  const fetch = (pr, after) => {
    calls.push(after);
    return after ? reviewPage([review({ id: "B" })]) : reviewPage([review({ id: "A" })], "cursor-1");
  };
  assert.deepEqual(
    listReviews(618, { fetch }).map((entry) => entry.id),
    ["A", "B"],
  );
  assert.deepEqual(calls, [undefined, "cursor-1"]);
});

for (const [name, body] of [
  ["a non-JSON page", "<html>"],
  ["a page with no review list", JSON.stringify({ data: { repository: null } })],
  [
    "a page with no paging information",
    JSON.stringify({ data: { repository: { pullRequest: { reviews: { nodes: [] } } } } }),
  ],
  [
    "a page with no next-page flag",
    JSON.stringify({ data: { repository: { pullRequest: { reviews: { pageInfo: {}, nodes: [] } } } } }),
  ],
  [
    "a next page with no cursor",
    JSON.stringify({
      data: { repository: { pullRequest: { reviews: { pageInfo: { hasNextPage: true }, nodes: [] } } } },
    }),
  ],
]) {
  test(`${name} aborts the review listing`, () => {
    assert.throws(() => listReviews(618, { fetch: () => body }));
  });
}

test("review listing refuses to page forever", () => {
  assert.throws(() => listReviews(618, { fetch: () => reviewPage([], "again") }), /partial sweep/);
});
