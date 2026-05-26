import type { ILikesService } from "@chirp/proto";
import { withErrorEnvelope } from "../errors";
import { validateSessionToken } from "../../middleware/auth";
import {
	getCommentLikeStatus,
	getPostLikeStatus,
	toggleCommentLike,
	togglePostLike,
} from "../../services/likes.service";

export const likesHandler: ILikesService = {
	async togglePostLike(request) {
		return withErrorEnvelope(
			async () => {
			const auth = validateSessionToken(request.sessionToken);
			const result = await togglePostLike(request.postId, auth.userId);

			return {
				success: true,
				liked: result.liked,
			};
			},
			(error) => ({
				success: false,
				liked: false,
				error: error.message,
			}),
		);
	},

	async toggleCommentLike(request) {
		return withErrorEnvelope(
			async () => {
			const auth = validateSessionToken(request.sessionToken);
			const result = await toggleCommentLike(request.commentId, auth.userId);

			return {
				success: true,
				liked: result.liked,
			};
			},
			(error) => ({
				success: false,
				liked: false,
				error: error.message,
			}),
		);
	},

	async getPostLikeStatus(request) {
		const auth = validateSessionToken(request.sessionToken);
		const result = await getPostLikeStatus(request.postId, auth.userId);

		return { liked: result.liked };
	},

	async getCommentLikeStatus(request) {
		const auth = validateSessionToken(request.sessionToken);
		const result = await getCommentLikeStatus(request.commentId, auth.userId);

		return { liked: result.liked };
	},
};
