import type { IFollowsService } from "@chirp/proto";
import { withErrorEnvelope } from "../errors";
import { validateSessionToken } from "../../middleware/auth";
import {
	getFollowerCount,
	getFollowingCount,
	getFollowStatus,
	toggleFollow,
} from "../../services/follows.service";

export const followsHandler: IFollowsService = {
	async toggleFollow(request) {
		return withErrorEnvelope(
			async () => {
			const auth = validateSessionToken(request.sessionToken);
			const result = await toggleFollow(request.username, auth.userId);

			return {
				success: true,
				following: result.following,
			};
			},
			(error) => ({
				success: false,
				following: false,
				error: error.message,
			}),
		);
	},

	async getFollowStatus(request) {
		const auth = validateSessionToken(request.sessionToken);
		const result = await getFollowStatus(request.username, auth.userId);

		return { following: result.following };
	},

	async getFollowerCount(request) {
		const result = await getFollowerCount(request.username);
		return { count: result.count };
	},

	async getFollowingCount(request) {
		const result = await getFollowingCount(request.username);
		return { count: result.count };
	},
};
