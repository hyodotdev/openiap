import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isolateGitEnvironment } from "./git-test-environment.mjs";

import {
  communityBlockEnd,
  communityBlockStart,
  communityReadmes,
  discoverFundingManifests,
  discoverReadmes,
  formatSupportDuration,
  renderCommunityBlock,
  renderFundingConfig,
  renderPackageFunding,
  renderSponsorBlock,
  resolveFundingLinks,
  sponsorBlockEnd,
  sponsorBlockStart,
  synchronizeCommunityBlock,
  synchronizePackageFunding,
  synchronizePubspecFunding,
  synchronizeReadme,
  synchronizeSponsorFiles,
  validateRegistry,
} from "./sync-sponsors.mjs";

const registry = {
  currentSponsors: [
    {
      id: "meta",
      name: "Meta",
      shortName: "Meta",
      tier: "Angel",
      url: "https://meta.example",
      logo: {
        src: "/meta.webp",
        height: 44,
        readme: { src: "/meta.svg", height: 80 },
      },
    },
    {
      id: "amazon",
      name: "Amazon",
      shortName: "Amazon",
      tier: "Angel",
      url: "https://amazon.example",
      logo: {
        src: "/amazon.webp",
        darkSrc: "/amazon-dark.webp",
        height: 44,
      },
    },
  ],
  inKindSupporters: [
    {
      id: "tool",
      name: "Tool",
      url: "https://tool.example",
      program: "Tool for Open Source",
      contribution: "a free plan for the maintainer",
      since: "2026-07-20",
      until: "2027-01-19",
      logo: { src: "/tool.svg", darkSrc: "/tool-dark.svg", height: 32 },
    },
  ],
  pastSupporters: [
    {
      id: "past",
      name: "Past",
      url: "https://past.example",
      tier: "Bronze",
      supported: "1 year",
      logo: { src: "/past.webp", height: 32 },
    },
  ],
  funding: {
    sponsorsPage: "https://openiap.dev/sponsors",
    githubHandle: "hyodotdev",
    openCollectiveSlug: "openiap",
    openCollectiveImageCache: "20260706",
    paypalUrl: "https://paypal.example",
    companyContactEmail: "sponsor@example.com",
    tiers: {
      source: "https://github.com/sponsors/example",
      monthly: [{ name: "Community", usd: 25, includes: "Individual support" }],
      oneTime: [{ name: "Boost", usd: 100, includes: "One-time support" }],
    },
  },
};

function writeSponsorAssets(root) {
  const publicRoot = path.join(root, "packages/docs/public");
  fs.mkdirSync(publicRoot, { recursive: true });

  for (const asset of [
    "meta.webp",
    "meta.svg",
    "amazon.webp",
    "amazon-dark.webp",
    "past.webp",
    "tool.svg",
    "tool-dark.svg",
  ]) {
    fs.writeFileSync(path.join(publicRoot, asset), asset);
  }
}

test("renders current, collective, and past supporters from one registry", () => {
  const block = renderSponsorBlock(registry);

  assert.match(block, /Meta/);
  assert.match(block, /amazon-dark\.webp/);
  assert.match(block, /OpenCollective sponsors/);
  assert.match(block, /Past supporters/);
  assert.match(block, /before the OpenIAP sponsor program: Past for 1 year\./u);
  assert.match(block, /### In-kind support/u);
  assert.match(
    block,
    /\[Tool for Open Source\]\(https:\/\/tool\.example\) provides a free plan for the maintainer for 6 months\./u,
  );
  assert.match(block, /tool-dark\.svg/u);
  assert.match(block, /\[openiap-github-sponsors\]/);
  assert.match(block, /\[openiap-paypal\]/);
  assert.match(block, /\[openiap-company-contact\]/);
  assert.ok(block.startsWith(sponsorBlockStart));
  assert.ok(block.endsWith(sponsorBlockEnd));
});

test("counts in-kind support in whole months, with an inclusive end", () => {
  assert.equal(formatSupportDuration("2026-07-20", "2027-01-19"), "6 months");
  assert.equal(formatSupportDuration("2026-07-20", "2026-08-19"), "1 month");
  assert.equal(formatSupportDuration("2026-07-20", "2026-09-18"), "1 month");
  assert.equal(formatSupportDuration("2026-01-01", "2026-12-31"), "12 months");
});

test("renders open-ended in-kind support without dates", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-open-ended-"));
  try {
    writeSponsorAssets(root);
    const openEnded = structuredClone(registry);
    delete openEnded.inKindSupporters[0].since;
    delete openEnded.inKindSupporters[0].until;

    validateRegistry(root, openEnded);
    assert.match(
      renderSponsorBlock(openEnded),
      /\[Tool for Open Source\]\(https:\/\/tool\.example\) provides a free plan for the maintainer\./u,
    );

    // Each supporter keeps its own line, or Markdown and Prettier join them.
    const twoSupporters = structuredClone(registry);
    twoSupporters.inKindSupporters.push({
      ...openEnded.inKindSupporters[0],
      id: "tool-two",
    });
    assert.match(
      renderSponsorBlock(twoSupporters),
      /for 6 months\.<br>\[Tool for Open Source\]/u,
    );

    const startOnly = structuredClone(registry);
    delete startOnly.inKindSupporters[0].until;
    assert.throws(
      () => validateRegistry(root, startOnly),
      /inKindSupporters\.tool\.until must be a YYYY-MM-DD date/u,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("keeps the blank lines Prettier adds around the block comments", () => {
  const block = renderSponsorBlock(registry);
  const { companyContactUrl } = resolveFundingLinks(registry.funding);

  // Prettier separates an HTML comment from the following heading and from
  // the preceding link definitions with a blank line; the generator must emit
  // that shape or a formatter pass drifts every managed README.
  assert.match(
    block,
    new RegExp(
      `^${sponsorBlockStart}\\n<!-- Generated by scripts/sync-sponsors\\.mjs from [^\\n]+ -->\\n\\n## Sponsors\\n`,
      "u",
    ),
  );
  assert.ok(
    block.endsWith(
      `[openiap-company-contact]: ${companyContactUrl}\n\n${sponsorBlockEnd}`,
    ),
  );
});

test("preserves the balanced sponsor layout across READMEs", () => {
  const packageBlock = renderSponsorBlock(registry);
  const rootBlock = renderSponsorBlock(registry, { repositoryAssets: true });

  assert.match(
    packageBlock,
    /src="https:\/\/openiap\.dev\/meta\.svg" alt="Meta" height="80"/u,
  );
  assert.match(
    packageBlock,
    /src="https:\/\/openiap\.dev\/amazon\.webp" alt="Amazon" height="44"/u,
  );
  assert.match(
    rootBlock,
    /src="packages\/docs\/public\/meta\.svg" alt="Meta" height="80"/u,
  );
  assert.match(
    rootBlock,
    /src="packages\/docs\/public\/amazon\.webp" alt="Amazon" height="44"/u,
  );
  // Whitespace inside a logo link renders as an underlined space on GitHub.
  for (const block of [packageBlock, rootBlock]) {
    assert.doesNotMatch(block, /<a href="[^"]*">\s|\s<\/a>/u);
  }
});

test("derives funding URLs from the canonical account names", () => {
  assert.deepEqual(resolveFundingLinks(registry.funding), {
    ...registry.funding,
    companyContactUrl: "mailto:sponsor@example.com",
    githubUrl: "https://github.com/sponsors/hyodotdev",
    openCollectiveUrl: "https://opencollective.com/openiap",
    openCollectiveSponsorsUrl: "https://opencollective.com/openiap#sponsors",
    openCollectiveBackersUrl: "https://opencollective.com/openiap#backers",
    openCollectiveSponsorUrl: "https://opencollective.com/openiap#sponsor",
    openCollectiveBackerUrl: "https://opencollective.com/openiap#backer",
  });

  assert.equal(
    resolveFundingLinks({
      ...registry.funding,
      companyContactEmail: "next@example.com",
    }).companyContactUrl,
    "mailto:next@example.com",
  );
});

test("replaces a generated block without touching surrounding README content", () => {
  const next = synchronizeReadme(
    `# Package\n\n${sponsorBlockStart}\nstale\n${sponsorBlockEnd}\n\n## License\nMIT\n`,
    "GENERATED",
  );

  assert.equal(next, "# Package\n\nGENERATED\n\n## License\nMIT\n");
});

test("inserts a missing block before the license", () => {
  assert.equal(
    synchronizeReadme("# Package\n\n## License\nMIT\n", "GENERATED"),
    "# Package\n\nGENERATED\n\n## License\nMIT\n",
  );
});

test("rejects hand-maintained sponsor sections", () => {
  assert.throws(
    () => synchronizeReadme("# Package\n\n## Sponsors\nOld\n", "GENERATED"),
    /unmanaged sponsor\/supporter heading/u,
  );
});

test("rejects hand-maintained past supporter sections", () => {
  assert.throws(
    () =>
      synchronizeReadme(
        "# Package\n\n## Past Supporters\nLegacy Co\n",
        "GENERATED",
      ),
    /unmanaged sponsor\/supporter heading/u,
  );
});

test("rejects hand-maintained sponsor sections outside a generated block", () => {
  assert.throws(
    () =>
      synchronizeReadme(
        `# Package\n\n${sponsorBlockStart}\nstale\n${sponsorBlockEnd}\n\n## Our Sponsors\nOld\n`,
        "GENERATED",
      ),
    /unmanaged sponsor\/supporter heading found outside generated block/u,
  );
});

test("rejects generated block markers that are out of order", () => {
  assert.throws(
    () =>
      synchronizeReadme(
        `# Package\n\n${sponsorBlockEnd}\nstale\n${sponsorBlockStart}\n`,
        "GENERATED",
      ),
    /generated sponsor block markers are out of order/u,
  );
});

test("rejects a sponsor tier without a price", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-registry-"));

  try {
    writeSponsorAssets(root);
    const unpriced = structuredClone(registry);
    delete unpriced.funding.tiers.monthly[0].usd;
    assert.throws(
      () => validateRegistry(root, unpriced),
      /funding\.tiers\.monthly\[0\]\.usd must be a positive whole number/u,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("rejects duplicate supporter ids and missing logo assets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-registry-"));

  try {
    writeSponsorAssets(root);
    const duplicate = structuredClone(registry);
    duplicate.pastSupporters[0].id = "meta";
    assert.throws(
      () => validateRegistry(root, duplicate),
      /duplicate supporter id: meta/u,
    );

    for (const until of ["2026-07-01", "2026-08-05"]) {
      const short = structuredClone(registry);
      short.inKindSupporters[0].until = until;
      assert.throws(
        () => validateRegistry(root, short),
        /inKindSupporters\.tool must span at least one whole month/u,
      );
    }

    const invalidDate = structuredClone(registry);
    invalidDate.inKindSupporters[0].since = "2026-02-30";
    assert.throws(
      () => validateRegistry(root, invalidDate),
      /inKindSupporters\.tool\.since must be a YYYY-MM-DD date/u,
    );

    const impossibleMonth = structuredClone(registry);
    impossibleMonth.inKindSupporters[0].since = "2026-13-01";
    assert.throws(
      () => validateRegistry(root, impossibleMonth),
      /inKindSupporters\.tool\.since must be a YYYY-MM-DD date/u,
    );

    const missingPeriod = structuredClone(registry);
    delete missingPeriod.pastSupporters[0].supported;
    assert.throws(
      () => validateRegistry(root, missingPeriod),
      /pastSupporters\.past\.supported must be a non-empty string/u,
    );

    const missingTier = structuredClone(registry);
    delete missingTier.pastSupporters[0].tier;
    assert.throws(
      () => validateRegistry(root, missingTier),
      /pastSupporters\.past\.tier must be a non-empty string/u,
    );

    const missingAsset = structuredClone(registry);
    missingAsset.currentSponsors[0].logo.src = "/missing.webp";
    assert.throws(
      () => validateRegistry(root, missingAsset),
      /logo\.src does not exist/u,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("discovers root, package, library, and specification READMEs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-sponsors-"));

  try {
    fs.mkdirSync(path.join(root, "packages/alpha"), { recursive: true });
    fs.mkdirSync(path.join(root, "packages/no-readme"), { recursive: true });
    fs.mkdirSync(path.join(root, "libraries/beta"), { recursive: true });
    fs.mkdirSync(path.join(root, "specs/gamma"), { recursive: true });
    fs.mkdirSync(path.join(root, "specs/neutral"), { recursive: true });
    fs.mkdirSync(path.join(root, "specs/no-readme"), {
      recursive: true,
    });
    fs.writeFileSync(path.join(root, "README.md"), "root");
    fs.writeFileSync(path.join(root, "packages/alpha/README.md"), "alpha");
    fs.writeFileSync(path.join(root, "libraries/beta/README.md"), "beta");
    // Specification READMEs opt in with the block markers.
    fs.writeFileSync(
      path.join(root, "specs/gamma/README.md"),
      `# Gamma\n\n${sponsorBlockStart}\n${sponsorBlockEnd}\n`,
    );
    fs.writeFileSync(path.join(root, "specs/neutral/README.md"), "# Neutral\n");
    // The umbrella README is not a package surface.
    fs.writeFileSync(
      path.join(root, "specs/README.md"),
      `${sponsorBlockStart}\n${sponsorBlockEnd}\n`,
    );

    assert.deepEqual(discoverReadmes(root), [
      "README.md",
      "libraries/beta/README.md",
      "packages/alpha/README.md",
      "specs/gamma/README.md",
      "specs/neutral/README.md",
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("writes every discovered surface and then reports a clean audit", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-sponsor-sync-"));

  try {
    for (const directory of [
      ".github",
      "packages/docs",
      "packages/alpha",
      "libraries/beta",
    ]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    writeSponsorAssets(root);

    fs.writeFileSync(
      path.join(root, "packages/docs/sponsor-registry.json"),
      JSON.stringify(registry),
    );
    fs.writeFileSync(path.join(root, "README.md"), "# Root\n");
    fs.writeFileSync(
      path.join(root, "packages/alpha/README.md"),
      "# Alpha\n\n## License\nMIT\n",
    );
    fs.writeFileSync(path.join(root, "libraries/beta/README.md"), "# Beta\n");
    fs.writeFileSync(path.join(root, ".github/FUNDING.yml"), "stale\n");

    fs.mkdirSync(path.join(root, "specs/neutral"), { recursive: true });
    fs.writeFileSync(path.join(root, "specs/neutral/README.md"), "# Neutral\n");

    assert.deepEqual(synchronizeSponsorFiles(root, { write: true }), [
      "README.md",
      "libraries/beta/README.md",
      "packages/alpha/README.md",
      ".github/FUNDING.yml",
    ]);
    assert.deepEqual(synchronizeSponsorFiles(root), []);
    // A specification README without markers is audited but never rewritten.
    assert.equal(
      fs.readFileSync(path.join(root, "specs/neutral/README.md"), "utf8"),
      "# Neutral\n",
    );
    fs.writeFileSync(
      path.join(root, "specs/neutral/README.md"),
      "# Neutral\n\n[Support](https://opencollective.com/openiap)\n",
    );
    assert.deepEqual(synchronizeSponsorFiles(root), [
      "specs/neutral/README.md: funding link found outside generated block; use an openiap-* reference",
    ]);
    fs.writeFileSync(
      path.join(root, "specs/neutral/README.md"),
      "# Neutral\n\n## Sponsors\n",
    );
    assert.match(
      synchronizeSponsorFiles(root)[0],
      /^specs\/neutral\/README\.md: unmanaged sponsor\/supporter heading/u,
    );
    fs.writeFileSync(path.join(root, "specs/neutral/README.md"), "# Neutral\n");

    const betaReadme = path.join(root, "libraries/beta/README.md");
    fs.writeFileSync(
      betaReadme,
      fs.readFileSync(betaReadme, "utf8").replace("OpenCollective", "Drift"),
    );
    assert.deepEqual(synchronizeSponsorFiles(root), [
      "libraries/beta/README.md",
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("rejects hardcoded funding URLs outside the generated block", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-funding-link-"));

  try {
    for (const directory of [".github", "packages/docs", "libraries"]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    writeSponsorAssets(root);
    fs.writeFileSync(
      path.join(root, "packages/docs/sponsor-registry.json"),
      JSON.stringify(registry),
    );
    fs.writeFileSync(
      path.join(root, "README.md"),
      "# Root\n\n[Contact](mailto:hyo@hyo.dev)\n",
    );
    fs.writeFileSync(path.join(root, ".github/FUNDING.yml"), "stale\n");

    assert.throws(
      () => synchronizeSponsorFiles(root, { write: true }),
      /funding link found outside generated block/u,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Git fixtures preserve the invoking worktree and index", (context) => {
  const environment = {
    PATH: process.env.PATH,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: os.devNull,
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-hook-owner-"));
  const worktree = `${root}-linked`;
  context.after(() => {
    fs.rmSync(worktree, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: environment,
    });
  git("init", "-q");
  fs.writeFileSync(path.join(root, "sentinel"), "committed\n");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "-qm",
    "owner",
  );
  git("worktree", "add", "-q", "-b", "linked", worktree);
  fs.writeFileSync(path.join(worktree, "sentinel"), "staged\n");
  git("-C", worktree, "add", "sentinel");
  const gitDir = git("-C", worktree, "rev-parse", "--absolute-git-dir").trim();
  const trackedState = [
    path.join(root, ".git/config"),
    path.join(gitDir, "index"),
  ];
  const before = trackedState.map((file) => fs.readFileSync(file));
  const refs = git("show-ref");
  execFileSync(
    process.execPath,
    [
      "--test",
      "--test-name-pattern=^(audits sponsor surfaces from the staged snapshot|production docs require a verified Vercel deployment result)$",
      fileURLToPath(import.meta.url),
      fileURLToPath(
        new URL("./release-branch-policy.test.mjs", import.meta.url),
      ),
    ],
    {
      cwd: worktree,
      env: {
        ...environment,
        GIT_DIR: gitDir,
        GIT_COMMON_DIR: path.join(root, ".git"),
        GIT_INDEX_FILE: path.join(gitDir, "index"),
        GIT_WORK_TREE: worktree,
      },
      stdio: "pipe",
    },
  );
  assert.equal(git("show-ref"), refs);
  for (const [index, file] of trackedState.entries()) {
    assert.deepEqual(fs.readFileSync(file), before[index], file);
  }
  assert.equal(
    fs.readFileSync(path.join(worktree, "sentinel"), "utf8"),
    "staged\n",
  );
});

test("audits sponsor surfaces from the staged snapshot", (context) => {
  isolateGitEnvironment(context);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-sponsor-index-"));

  try {
    for (const directory of [
      ".github",
      "packages/docs",
      "packages/alpha",
      "libraries/beta",
      "specs/gamma",
      "specs/neutral",
    ]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    writeSponsorAssets(root);
    fs.writeFileSync(
      path.join(root, "packages/docs/sponsor-registry.json"),
      JSON.stringify(registry),
    );
    fs.writeFileSync(path.join(root, "README.md"), "# Root\n");
    fs.writeFileSync(path.join(root, "packages/alpha/README.md"), "# Alpha\n");
    fs.writeFileSync(path.join(root, "libraries/beta/README.md"), "# Beta\n");
    fs.writeFileSync(
      path.join(root, "specs/gamma/README.md"),
      `# Gamma\n\n${sponsorBlockStart}\n${sponsorBlockEnd}\n`,
    );
    fs.writeFileSync(path.join(root, "specs/neutral/README.md"), "# Neutral\n");
    fs.writeFileSync(path.join(root, ".github/FUNDING.yml"), "stale\n");
    synchronizeSponsorFiles(root, { write: true });
    assert.equal(
      fs.readFileSync(path.join(root, "specs/neutral/README.md"), "utf8"),
      "# Neutral\n",
    );

    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=OpenIAP Test",
        "-c",
        "user.email=test@openiap.dev",
        "commit",
        "-qm",
        "fixture",
      ],
      { cwd: root },
    );

    const changedRegistry = structuredClone(registry);
    changedRegistry.currentSponsors[0].url = "https://meta.changed.example";
    fs.writeFileSync(
      path.join(root, "packages/docs/sponsor-registry.json"),
      JSON.stringify(changedRegistry),
    );
    synchronizeSponsorFiles(root, { write: true });
    execFileSync("git", ["add", "packages/docs/sponsor-registry.json"], {
      cwd: root,
    });
    fs.rmSync(path.join(root, "packages/alpha/README.md"));
    fs.mkdirSync(path.join(root, "packages/untracked"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "packages/untracked/README.md"),
      "# Untracked\n\n[Support](https://opencollective.com/openiap)\n",
    );

    assert.deepEqual(synchronizeSponsorFiles(root, { staged: true }), [
      "README.md",
      "libraries/beta/README.md",
      "packages/alpha/README.md",
      "specs/gamma/README.md",
    ]);
    // The neutral specification README is audited from the index and stays clean.
    assert.ok(
      discoverReadmes(root, { staged: true }).includes(
        "specs/neutral/README.md",
      ),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("renders GitHub funding configuration from the registry", () => {
  const funding = renderFundingConfig(registry);

  assert.match(funding, /github: hyodotdev/);
  assert.doesNotMatch(funding, /open_collective/);
  assert.match(funding, /https:\/\/paypal\.example/);
});

const touchpoints = {
  readmeSection: "## Built something with <package>?\n\nList it.",
};

test("names the package in the generated community section", () => {
  assert.equal(
    renderCommunityBlock(touchpoints, "expo-iap"),
    [
      communityBlockStart,
      "<!-- Generated by scripts/sync-sponsors.mjs from packages/docs/community-touchpoints.json. -->",
      "",
      "## Built something with expo-iap?",
      "",
      "List it.",
      "",
      communityBlockEnd,
    ].join("\n"),
  );
});

test("places a missing community block before the sponsor block and replaces a stale one", () => {
  const block = (text) =>
    `${communityBlockStart}\n${text}\n${communityBlockEnd}`;
  const readme = `# Package\n\nIntro\n\n${sponsorBlockStart}\nS\n${sponsorBlockEnd}\n`;
  const inserted = synchronizeCommunityBlock(readme, block("new"));
  assert.equal(
    inserted,
    `# Package\n\nIntro\n\n${block("new")}\n\n${sponsorBlockStart}\nS\n${sponsorBlockEnd}\n`,
  );
  assert.equal(synchronizeCommunityBlock(inserted, block("new")), inserted);
  assert.equal(
    synchronizeCommunityBlock(
      inserted.replace(block("new"), block("old")),
      block("new"),
    ),
    inserted,
  );
});

test("the community section covers the seven libraries and the CLI", () => {
  assert.deepEqual(Object.values(communityReadmes).sort(), [
    "@hyodotdev/openiap",
    "OpenIap.Maui",
    "crosstive-iap",
    "expo-iap",
    "flutter_inapp_purchase",
    "godot-iap",
    "kmp-iap",
    "react-native-iap",
  ]);
});

test("puts npm funding after the homepage, repository, and bugs keys", () => {
  const funding = renderPackageFunding(resolveFundingLinks(registry.funding));
  const manifest = `${JSON.stringify(
    { name: "pkg", homepage: "https://h.example", scripts: { test: "t" } },
    null,
    2,
  )}\n`;
  const next = synchronizePackageFunding(manifest, funding);
  assert.deepEqual(Object.keys(JSON.parse(next)), [
    "name",
    "homepage",
    "funding",
    "scripts",
  ]);
  assert.deepEqual(JSON.parse(next).funding, funding);
  assert.equal(synchronizePackageFunding(next, funding), next);
});

test("puts pubspec funding after the repository line and replaces a stale list", () => {
  const funding = [{ url: "https://a.example" }, { url: "https://b.example" }];
  const pubspec =
    "name: pkg\nhomepage: https://h.example\nrepository: https://r.example\nenvironment:\n  sdk: '>=3.0.0'\n";
  const next = synchronizePubspecFunding(pubspec, funding);
  assert.equal(
    next,
    "name: pkg\nhomepage: https://h.example\nrepository: https://r.example\nfunding:\n  - https://a.example\n  - https://b.example\nenvironment:\n  sdk: '>=3.0.0'\n",
  );
  assert.equal(synchronizePubspecFunding(next, funding), next);
  assert.equal(
    synchronizePubspecFunding(next, [{ url: "https://c.example" }]),
    "name: pkg\nhomepage: https://h.example\nrepository: https://r.example\nfunding:\n  - https://c.example\nenvironment:\n  sdk: '>=3.0.0'\n",
  );
});

test("funds published packages and specifications that opted in, nothing private", () => {
  assert.deepEqual(discoverFundingManifests(), [
    "libraries/crosstive-iap/modules/iap/package.json",
    "libraries/expo-iap/package.json",
    "libraries/react-native-iap/package.json",
    "packages/cli/package.json",
    "packages/web/package.json",
    "specs/client/package.json",
  ]);
});
