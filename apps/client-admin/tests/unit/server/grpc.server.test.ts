import { describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/session.server", () => ({
	getAdminSessionData: vi.fn(),
}));

import { getAdminSessionData } from "../../../src/lib/session.server";
import {
	getAdminGrpcSessionToken,
	requireAdminGrpcSessionToken,
} from "../../../src/lib/grpc.server";

describe("Admin gRPC trust establishment", () => {
	it("replays the API-issued admin session token verbatim instead of minting a new one", async () => {
		vi.mocked(getAdminSessionData).mockResolvedValue({
			userId: "admin-123",
			username: "admin",
			role: "admin",
			sessionToken: "api-issued-admin-token",
		});

		await expect(getAdminGrpcSessionToken()).resolves.toBe("api-issued-admin-token");
	});

	it("returns undefined when no authenticated admin session exists", async () => {
		vi.mocked(getAdminSessionData).mockResolvedValue(null);

		await expect(getAdminGrpcSessionToken()).resolves.toBeUndefined();
	});

	it("rejects protected admin calls when no API-issued session token is present", async () => {
		vi.mocked(getAdminSessionData).mockResolvedValue(null);

		await expect(requireAdminGrpcSessionToken()).rejects.toThrow(
			"Admin authentication required",
		);
	});
});
