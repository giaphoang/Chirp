import { type ChirpClient, createChirpClient } from "@chirp/grpc-client";
import { getSessionData } from "./session.server";

// gRPC API host
const GRPC_HOST = process.env.GRPC_API_HOST || "localhost:50051";
const TRACE_ID_METADATA_KEY = "x-trace-id";

// Singleton gRPC client
let grpcClient: ChirpClient | null = null;

/**
 * Get or create the gRPC client singleton
 */
export function getGrpcClient(): ChirpClient {
	if (!grpcClient) {
		grpcClient = createChirpClient({
			host: GRPC_HOST,
			secure: process.env.NODE_ENV === "production",
		});
	}
	return grpcClient;
}

type RpcMetadata = Record<string, string | string[] | undefined>;
type FinishedUnaryCall<O> = {
	headers: RpcMetadata;
	response: O;
	trailers: RpcMetadata;
};
type UnaryCallLike<O> = PromiseLike<FinishedUnaryCall<O>>;
type RpcErrorLike = Error & {
	code?: string;
	meta?: RpcMetadata;
};

function getTraceId(metadata: RpcMetadata | undefined): string | undefined {
	const value = metadata?.[TRACE_ID_METADATA_KEY];
	if (Array.isArray(value)) {
		return typeof value[0] === "string" ? value[0] : undefined;
	}
	return typeof value === "string" ? value : undefined;
}

export async function executeUnaryCall<O>(call: UnaryCallLike<O>) {
	try {
		const result = await call;
		return {
			response: result.response,
			traceId: getTraceId(result.trailers) || getTraceId(result.headers),
		};
	} catch (error) {
		if (error instanceof Error) {
			const rpcError = error as RpcErrorLike;
			const enriched = new Error(error.message) as Error & {
				traceId?: string;
				grpcCode?: string;
			};
			enriched.name = "GrpcRequestError";
			enriched.traceId = getTraceId(rpcError.meta);
			enriched.grpcCode = rpcError.code;
			throw enriched;
		}
		throw error;
	}
}

/**
 * Gets the current session token for gRPC calls
 * Returns undefined if user is not authenticated
 */
export async function getGrpcSessionToken(): Promise<string | undefined> {
	const session = await getSessionData();
	if (!session) {
		return undefined;
	}
	return session.sessionToken;
}

/**
 * Gets a required session token, throws if not authenticated
 */
export async function requireGrpcSessionToken(): Promise<string> {
	const token = await getGrpcSessionToken();
	if (!token) {
		throw new Error("Authentication required");
	}
	return token;
}

/**
 * Helper to convert proto Timestamp to Date
 */
export function fromProtoTimestamp(
	timestamp: { seconds: bigint; nanos: number } | undefined,
): Date {
	if (!timestamp) {
		return new Date();
	}
	return new Date(Number(timestamp.seconds) * 1000 + Math.floor(timestamp.nanos / 1000000));
}
