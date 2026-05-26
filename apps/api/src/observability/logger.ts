import { getRequestContext } from "./request-context";

type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

function serializeError(error: unknown) {
	if (!(error instanceof Error)) {
		return error;
	}

	return {
		name: error.name,
		message: error.message,
		stack: error.stack,
	};
}

function emit(level: LogLevel, event: string, fields: Record<string, unknown> = {}) {
	const context = getRequestContext();
	const record = {
		timestamp: new Date().toISOString(),
		level,
		event,
		traceId: context?.traceId,
		service: context?.service,
		method: context?.method,
		authUserId: context?.auth?.userId,
		authUsername: context?.auth?.username,
		authRole: context?.auth?.role,
		...fields,
	};

	const line = JSON.stringify(record, (_key, value) => {
		if (value instanceof Error) {
			return serializeError(value);
		}
		return value;
	});

	switch (level) {
		case "ERROR":
			console.error(line);
			return;
		case "WARN":
			console.warn(line);
			return;
		default:
			console.log(line);
	}
}

export const logger = {
	debug(event: string, fields?: Record<string, unknown>) {
		emit("DEBUG", event, fields);
	},
	info(event: string, fields?: Record<string, unknown>) {
		emit("INFO", event, fields);
	},
	warn(event: string, fields?: Record<string, unknown>) {
		emit("WARN", event, fields);
	},
	error(event: string, fields?: Record<string, unknown>) {
		emit("ERROR", event, fields);
	},
};
