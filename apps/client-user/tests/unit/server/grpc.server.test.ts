import { describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/session.server", () => ({
	getSessionData: vi.fn(),
}));

import { getSessionData } from "../../../src/lib/session.server";
import { getGrpcSessionToken, requireGrpcSessionToken } from "../../../src/lib/grpc.server";

describe("User gRPC trust establishment", () => {
	it("replays the API-issued session token verbatim instead of minting a new one", async () => {
		vi.mocked(getSessionData).mockResolvedValue({
			userId: "user-123",
			username: "alice",
			sessionToken: "api-issued-session-token",
		});

		await expect(getGrpcSessionToken()).resolves.toBe("api-issued-session-token");
	});

	it("returns undefined when no authenticated session exists", async () => {
		vi.mocked(getSessionData).mockResolvedValue(null);

		await expect(getGrpcSessionToken()).resolves.toBeUndefined();
	});

	it("rejects protected calls when no API-issued session token is present", async () => {
		vi.mocked(getSessionData).mockResolvedValue(null);

		await expect(requireGrpcSessionToken()).rejects.toThrow("Authentication required");
	});
});
