import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/lib/session.server", () => ({
	setSessionData: vi.fn(),
	clearSessionData: vi.fn(),
	getSessionData: vi.fn(),
}));

vi.mock("../../../src/lib/grpc.server", () => ({
	getGrpcClient: vi.fn(),
	getGrpcSessionToken: vi.fn(),
	fromProtoTimestamp: vi.fn((ts: { seconds: number } | undefined) =>
		ts ? new Date(ts.seconds * 1000) : undefined,
	),
}));

vi.mock("@tanstack/react-start", () => ({
	createServerFn: () => ({
		inputValidator: () => ({
			handler: <T>(fn: (ctx: { data: unknown }) => Promise<T>) => {
				const callable = (data: unknown) => fn({ data });
				callable.handler = fn;
				return callable;
			},
		}),
		handler: <T>(fn: (ctx: { data: unknown }) => Promise<T>) => {
			const callable = () => fn({ data: undefined });
			callable.handler = fn;
			return callable;
		},
	}),
}));

import { getGrpcClient, getGrpcSessionToken } from "../../../src/lib/grpc.server";
import {
	clearSessionData,
	getSessionData,
	setSessionData,
} from "../../../src/lib/session.server";
import {
	getCurrentUser,
	loginUser,
	logoutUser,
	registerUser,
} from "../../../src/server/functions/auth";

type LoginResult = { success: boolean; userId: string };
type RegisterResult = { success: boolean; userId: string };
type LogoutResult = { success: boolean };
type CurrentUserResult = {
	id: string;
	email: string;
	username: string;
	displayName: string;
	avatarUrl: string | undefined;
	bio: string | undefined;
	role: string;
	createdAt: Date | undefined;
} | null;

const callLoginUser = loginUser as unknown as (data: {
	email: string;
	password: string;
}) => Promise<LoginResult>;
const callRegisterUser = registerUser as unknown as (data: {
	email: string;
	username: string;
	displayName: string;
	password: string;
}) => Promise<RegisterResult>;
const callLogoutUser = logoutUser as unknown as () => Promise<LogoutResult>;
const callGetCurrentUser = getCurrentUser as unknown as () => Promise<CurrentUserResult>;

describe("User auth trust establishment", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	it("stores the API-issued session token on login instead of reconstructing auth locally", async () => {
		const mockClient = {
			auth: {
				login: vi.fn().mockResolvedValue({
					response: {
						success: true,
						sessionToken: "api-issued-login-token",
						userId: "user-123",
					},
				}),
				validateSession: vi.fn().mockResolvedValue({
					response: {
						valid: true,
						username: "alice",
					},
				}),
			},
		};

		vi.mocked(getGrpcClient).mockReturnValue(mockClient as never);
		vi.mocked(setSessionData).mockResolvedValue(undefined);

		await expect(
			callLoginUser({ email: "alice@test.com", password: "password123" }),
		).resolves.toEqual({
			success: true,
			userId: "user-123",
		});

		expect(setSessionData).toHaveBeenCalledWith({
			userId: "user-123",
			username: "alice",
			sessionToken: "api-issued-login-token",
		});
	});

	it("stores the API-issued session token on registration", async () => {
		const mockClient = {
			auth: {
				register: vi.fn().mockResolvedValue({
					response: {
						success: true,
						sessionToken: "api-issued-register-token",
						userId: "user-456",
					},
				}),
			},
		};

		vi.mocked(getGrpcClient).mockReturnValue(mockClient as never);
		vi.mocked(setSessionData).mockResolvedValue(undefined);

		await expect(
			callRegisterUser({
				email: "new@example.com",
				username: "newuser",
				displayName: "New User",
				password: "password123",
			}),
		).resolves.toEqual({
			success: true,
			userId: "user-456",
		});

		expect(setSessionData).toHaveBeenCalledWith({
			userId: "user-456",
			username: "newuser",
			sessionToken: "api-issued-register-token",
		});
	});

	it("forwards the stored API-issued session token during logout", async () => {
		const mockClient = {
			auth: {
				logout: vi.fn().mockResolvedValue({ response: { success: true } }),
			},
		};

		vi.mocked(getGrpcClient).mockReturnValue(mockClient as never);
		vi.mocked(getGrpcSessionToken).mockResolvedValue("stored-api-token");
		vi.mocked(clearSessionData).mockResolvedValue(undefined);

		await expect(callLogoutUser()).resolves.toEqual({ success: true });

		expect(mockClient.auth.logout).toHaveBeenCalledWith({ sessionToken: "stored-api-token" });
		expect(clearSessionData).toHaveBeenCalled();
	});

	it("uses the stored API-issued session token for current-user lookups", async () => {
		vi.mocked(getSessionData).mockResolvedValue({
			userId: "user-123",
			username: "alice",
			sessionToken: "stored-api-token",
		});
		vi.mocked(getGrpcSessionToken).mockResolvedValue("stored-api-token");

		const mockClient = {
			auth: {
				getCurrentUser: vi.fn().mockResolvedValue({
					response: {
						id: "user-123",
						email: "alice@test.com",
						username: "alice",
						displayName: "Alice Johnson",
						avatarUrl: "https://example.com/avatar.jpg",
						bio: "hello",
						role: "user",
						createdAt: { seconds: 1704067200, nanos: 0 },
					},
				}),
			},
		};

		vi.mocked(getGrpcClient).mockReturnValue(mockClient as never);

		await expect(callGetCurrentUser()).resolves.toMatchObject({
			id: "user-123",
			email: "alice@test.com",
			username: "alice",
			role: "user",
		});

		expect(mockClient.auth.getCurrentUser).toHaveBeenCalledWith({
			sessionToken: "stored-api-token",
		});
	});
});
