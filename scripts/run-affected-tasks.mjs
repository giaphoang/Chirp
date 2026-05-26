#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process";

const tasks = process.argv.slice(2);

if (tasks.length === 0) {
	console.error("Expected at least one Turbo task.");
	process.exit(1);
}

const baseRef = process.env.TURBO_BASE_REF;

if (!baseRef) {
	console.error("TURBO_BASE_REF is required.");
	process.exit(1);
}

const globalMatchers = [
	/^package\.json$/,
	/^pnpm-lock\.yaml$/,
	/^pnpm-workspace\.yaml$/,
	/^turbo\.json$/,
	/^biome\.json$/,
	/^tooling\//,
	/^scripts\//,
	/^\.githooks\//,
	/^\.github\/workflows\//,
];

const changedFiles = execFileSync(
	"git",
	["diff", "--name-only", "--diff-filter=ACMR", `${baseRef}...HEAD`],
	{ encoding: "utf8" },
)
	.split("\n")
	.map((file) => file.trim())
	.filter(Boolean);

const shouldRunEverything =
	changedFiles.length === 0 ||
	changedFiles.some((file) => globalMatchers.some((matcher) => matcher.test(file)));

const turboArgs = ["turbo", "run", ...tasks, "--continue=never"];

if (!shouldRunEverything) {
	turboArgs.push(`--filter=...[${baseRef}]`);
}

console.log(
	shouldRunEverything
		? `Running full Turbo validation for: ${tasks.join(", ")}`
		: `Running affected Turbo validation from ${baseRef} for: ${tasks.join(", ")}`,
);

const result = spawnSync("pnpm", turboArgs, { stdio: "inherit" });

if (result.error) {
	console.error(result.error.message);
	process.exit(1);
}

process.exit(result.status ?? 1);
