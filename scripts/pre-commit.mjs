#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const stagedFiles = execFileSync(
	"git",
	["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
	{ encoding: "utf8" },
)
	.split("\n")
	.map((file) => file.trim())
	.filter(Boolean);

if (stagedFiles.length === 0) {
	process.exit(0);
}

const run = (command, args) => {
	const result = spawnSync(command, args, { stdio: "inherit" });

	if (result.error) {
		console.error(result.error.message);
		process.exit(1);
	}

	if (result.status !== 0) {
		process.exit(result.status ?? 1);
	}
};

run("pnpm", [
	"exec",
	"biome",
	"check",
	"--staged",
	"--no-errors-on-unmatched",
]);

const globalMatchers = [
	/^package\.json$/,
	/^pnpm-lock\.yaml$/,
	/^pnpm-workspace\.yaml$/,
	/^turbo\.json$/,
	/^biome\.json$/,
	/^tooling\//,
	/^scripts\//,
	/^\.githooks\//,
];

const shouldRunEverything = stagedFiles.some((file) =>
	globalMatchers.some((matcher) => matcher.test(file)),
);

const filters = [];

if (!shouldRunEverything) {
	const workspaceRoots = new Set();

	for (const file of stagedFiles) {
		const match = file.match(/^(apps|packages)\/[^/]+/);

		if (!match) {
			continue;
		}

		const workspaceRoot = match[0];
		const packageJsonPath = path.join(repoRoot, workspaceRoot, "package.json");

		if (existsSync(packageJsonPath)) {
			workspaceRoots.add(workspaceRoot);
		}
	}

	for (const workspaceRoot of workspaceRoots) {
		const packageJsonPath = path.join(repoRoot, workspaceRoot, "package.json");
		const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));

		if (typeof packageJson.name === "string" && packageJson.name.length > 0) {
			filters.push(`--filter=...${packageJson.name}`);
		}
	}
}

if (shouldRunEverything || filters.length > 0) {
	run("pnpm", [
		"turbo",
		"run",
		"typecheck",
		"test:unit",
		"--continue=never",
		...filters,
	]);
}
