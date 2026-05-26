import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestAuthContext {
	userId: string;
	username?: string;
	role?: string;
}

export interface RequestContextState {
	traceId: string;
	service: string;
	method: string;
	startTimeMs: number;
	auth?: RequestAuthContext;
}

const requestContextStorage = new AsyncLocalStorage<RequestContextState>();

export function runWithRequestContext<T>(
	context: RequestContextState,
	callback: () => Promise<T>,
): Promise<T> {
	return requestContextStorage.run(context, callback);
}

export function getRequestContext(): RequestContextState | undefined {
	return requestContextStorage.getStore();
}

export function setRequestAuthContext(auth: RequestAuthContext): void {
	const context = requestContextStorage.getStore();
	if (!context) {
		return;
	}
	context.auth = auth;
}
