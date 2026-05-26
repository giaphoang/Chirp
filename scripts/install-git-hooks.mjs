#!/usr/bin/env node

import { execFileSync } from "node:child_process";

try {
	execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { stdio: "ignore" });
	execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
		stdio: "ignore",
	});
} catch {
	// Skip hook installation outside a git worktree or in restricted environments.
}
