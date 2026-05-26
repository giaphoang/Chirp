import { randomUUID } from "node:crypto";
import type { MethodInfo, ServerCallContext, ServiceInfo } from "@protobuf-ts/runtime-rpc";
import { toAppError, toRpcError, TRACE_ID_METADATA_KEY } from "./errors";
import { logger } from "../observability/logger";
import { runWithRequestContext } from "../observability/request-context";

function sanitizeValue(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sanitizeValue);
	}

	if (!value || typeof value !== "object") {
		return value;
	}

	return Object.fromEntries(
		Object.entries(value).map(([key, entryValue]) => {
			if (key === "password" || key === "sessionToken") {
				return [key, "[REDACTED]"];
			}
			return [key, sanitizeValue(entryValue)];
		}),
	);
}

function summarizeResponse(response: unknown) {
	if (!response || typeof response !== "object") {
		return response;
	}

	const value = response as Record<string, unknown>;
	return {
		success: typeof value.success === "boolean" ? value.success : undefined,
		valid: typeof value.valid === "boolean" ? value.valid : undefined,
		postCount: Array.isArray(value.posts) ? value.posts.length : undefined,
		commentCount: Array.isArray(value.comments) ? value.comments.length : undefined,
		userCount: Array.isArray(value.users) ? value.users.length : undefined,
		notificationCount: Array.isArray(value.notifications) ? value.notifications.length : undefined,
		total: typeof value.total === "number" ? value.total : undefined,
	};
}

function formatDeadline(deadline: Date | undefined): string | undefined {
	if (!(deadline instanceof Date)) {
		return undefined;
	}

	const time = deadline.getTime();
	if (Number.isNaN(time)) {
		return undefined;
	}

	return new Date(time).toISOString();
}

async function invokeWithContext(
	serviceInfo: ServiceInfo,
	methodInfo: MethodInfo,
	request: unknown,
	context: ServerCallContext,
	callback: () => Promise<unknown>,
) {
	const traceId = randomUUID();
	context.sendResponseHeaders({ [TRACE_ID_METADATA_KEY]: traceId });
	context.trailers = {
		...context.trailers,
		[TRACE_ID_METADATA_KEY]: traceId,
	};

	const startedAt = Date.now();

	return runWithRequestContext(
		{
			traceId,
			service: serviceInfo.typeName,
			method: methodInfo.name,
			startTimeMs: startedAt,
		},
		async () => {
			logger.info("grpc.request.start", {
				deadline: formatDeadline(context.deadline),
				request: sanitizeValue(request),
			});

			try {
				const response = await callback();
				logger.info("grpc.request.finish", {
					durationMs: Date.now() - startedAt,
					statusCode: context.status.code,
					response: summarizeResponse(response),
				});
				return response;
			} catch (error) {
				const appError = toAppError(error);
				const rpcError = toRpcError(error);
				logger[appError.logLevel]("grpc.request.error", {
					durationMs: Date.now() - startedAt,
					statusCode: rpcError.code,
					errorCategory: appError.category,
					error,
				});
				throw rpcError;
			}
		},
	);
}

export function wrapGrpcService<T extends object>(
	serviceInfo: ServiceInfo,
	implementation: T,
): T {
	const wrapped: Record<string, unknown> = {};
	const source = implementation as Record<string, unknown>;

	for (const methodInfo of serviceInfo.methods) {
		const original = source[methodInfo.localName];

		if (typeof original !== "function") {
			continue;
		}

		wrapped[methodInfo.localName] = function wrappedMethod(
			this: unknown,
			request: unknown,
			context: ServerCallContext,
		) {
			return invokeWithContext(serviceInfo, methodInfo, request, context, () =>
				(original as (request: unknown, context?: ServerCallContext) => Promise<unknown>).call(
					this,
					request,
					context,
				),
			);
		};
	}

	return wrapped as T;
}
