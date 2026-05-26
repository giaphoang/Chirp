import {
	createHash,
	randomBytes,
	scrypt as scryptCallback,
	timingSafeEqual,
	type ScryptOptions,
} from "crypto";

const LEGACY_PASSWORD_SALT = "salt";
const PASSWORD_HASH_PREFIX = "scrypt";
const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

function scryptAsync(
	password: string,
	salt: string,
	keylen: number,
	options: ScryptOptions,
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scryptCallback(password, salt, keylen, options, (error, derivedKey) => {
			if (error) {
				reject(error);
				return;
			}
			resolve(derivedKey);
		});
	});
}

/**
 * Generate a simple ID
 */
export function generateId(): string {
	return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(SCRYPT_SALT_BYTES).toString("hex");
	const derivedKey = await scryptAsync(password, salt, SCRYPT_KEYLEN, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
	});

	return [
		PASSWORD_HASH_PREFIX,
		String(SCRYPT_N),
		String(SCRYPT_R),
		String(SCRYPT_P),
		salt,
		derivedKey.toString("hex"),
	].join("$");
}

export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
	if (isLegacyPasswordHash(hashedPassword)) {
		return timingSafeCompare(createLegacyPasswordHash(password), hashedPassword);
	}

	const parts = hashedPassword.split("$");
	if (parts.length !== 6 || parts[0] !== PASSWORD_HASH_PREFIX) {
		return false;
	}

	const [, nString, rString, pString, salt, expectedHex] = parts;
	const N = Number(nString);
	const r = Number(rString);
	const p = Number(pString);

	if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
		return false;
	}

	const derivedKey = await scryptAsync(password, salt, expectedHex.length / 2, {
		N,
		r,
		p,
	});

	return timingSafeCompare(derivedKey.toString("hex"), expectedHex);
}

export function needsPasswordRehash(hashedPassword: string): boolean {
	return isLegacyPasswordHash(hashedPassword);
}

function createLegacyPasswordHash(password: string): string {
	const hash = createHash("sha256");
	hash.update(password + LEGACY_PASSWORD_SALT);
	return hash.digest("hex");
}

function isLegacyPasswordHash(hashedPassword: string): boolean {
	return /^[a-f0-9]{64}$/i.test(hashedPassword);
}

function timingSafeCompare(left: string, right: string): boolean {
	const leftBuffer = Buffer.from(left);
	const rightBuffer = Buffer.from(right);

	if (leftBuffer.length !== rightBuffer.length) {
		return false;
	}

	return timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * Convert Date to protobuf Timestamp
 */
export function toProtoTimestamp(date: Date): { seconds: bigint; nanos: number } {
	const ms = date.getTime();
	return {
		seconds: BigInt(Math.floor(ms / 1000)),
		nanos: (ms % 1000) * 1000000,
	};
}

/**
 * Convert protobuf Timestamp to Date
 */
export function fromProtoTimestamp(timestamp: { seconds: bigint; nanos: number }): Date {
	return new Date(Number(timestamp.seconds) * 1000 + timestamp.nanos / 1000000);
}
