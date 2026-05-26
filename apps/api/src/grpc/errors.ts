import { RpcError } from "@protobuf-ts/runtime-rpc";
import { getRequestContext } from "../observability/request-context";

export const TRACE_ID_METADATA_KEY = "x-trace-id";

type GrpcCode =
	| "ALREADY_EXISTS"
	| "FAILED_PRECONDITION"
	| "INTERNAL"
	| "INVALID_ARGUMENT"
	| "NOT_FOUND"
	| "PERMISSION_DENIED"
	| "UNAUTHENTICATED";

type ErrorCategory =
	| "authentication"
	| "authorization"
	| "conflict"
	| "internal"
	| "not_found"
	| "validation";

type LogLevel = "warn" | "error";

export class AppError extends Error {
	readonly grpcCode: GrpcCode;
	readonly category: ErrorCategory;
	readonly logLevel: LogLevel;

	constructor(message: string, grpcCode: GrpcCode, category: ErrorCategory, logLevel: LogLevel) {
		super(message);
		this.name = "AppError";
		this.grpcCode = grpcCode;
		this.category = category;
		this.logLevel = logLevel;
	}
}

export function withErrorEnvelope<TSuccess, TError>(
	callback: () => Promise<TSuccess>,
	onError: (error: AppError) => TError,
): Promise<TSuccess | TError> {
	return callback().catch((error) => onError(toAppError(error)));
}

export function toAppError(error: unknown): AppError {
	if (error instanceof AppError) {
		return error;
	}

	const message = error instanceof Error ? error.message : "Internal server error";
	const normalized = message.toLowerCase();

	if (
		normalized.includes("invalid or expired session token") ||
		normalized.includes("authentication required")
	) {
		return new AppError(message, "UNAUTHENTICATED", "authentication", "warn");
	}

	if (
		normalized.includes("admin access required") ||
		normalized.includes("super admin access required") ||
		normalized.includes("unauthorized") ||
		normalized.includes("you can only") ||
		normalized.includes("account banned") ||
		normalized.includes("cannot ban admin users") ||
		normalized.includes("cannot delete admin users")
	) {
		return new AppError(message, "PERMISSION_DENIED", "authorization", "warn");
	}

	if (
		normalized.includes("already exists") ||
		normalized.includes("already taken") ||
		normalized.includes("duplicate")
	) {
		return new AppError(message, "ALREADY_EXISTS", "conflict", "warn");
	}

	if (normalized.includes("not found")) {
		return new AppError(message, "NOT_FOUND", "not_found", "warn");
	}

	if (
		normalized.includes("invalid role") ||
		normalized.includes("required") ||
		normalized.includes("280 characters") ||
		normalized.includes("edit window") ||
		normalized.includes("cannot reply to a reply")
	) {
		return new AppError(message, "INVALID_ARGUMENT", "validation", "warn");
	}

	if (normalized.includes("failed precondition")) {
		return new AppError(message, "FAILED_PRECONDITION", "validation", "warn");
	}

	return new AppError(message, "INTERNAL", "internal", "error");
}

export function toRpcError(error: unknown): RpcError {
	const appError = toAppError(error);
	const traceId = getRequestContext()?.traceId;

	return new RpcError(appError.message, appError.grpcCode, {
		...(traceId ? { [TRACE_ID_METADATA_KEY]: traceId } : {}),
		errorCategory: appError.category,
	});
}
