import type { IBookmarksService } from "@chirp/proto";
import { withErrorEnvelope } from "../errors";
import { validateSessionToken } from "../../middleware/auth";
import {
	getBookmarkedPosts,
	getBookmarkStatus,
	toggleBookmark,
} from "../../services/bookmarks.service";
import { toProtoTimestamp } from "../../services/utils";

export const bookmarksHandler: IBookmarksService = {
	async toggleBookmark(request) {
		return withErrorEnvelope(
			async () => {
			const auth = validateSessionToken(request.sessionToken);
			const result = await toggleBookmark(request.postId, auth.userId);

			return {
				success: true,
				bookmarked: result.bookmarked,
			};
			},
			(error) => ({
				success: false,
				bookmarked: false,
				error: error.message,
			}),
		);
	},

	async getBookmarkStatus(request) {
		const auth = validateSessionToken(request.sessionToken);
		const result = await getBookmarkStatus(request.postId, auth.userId);

		return { bookmarked: result.bookmarked };
	},

	async getBookmarkedPosts(request) {
		const auth = validateSessionToken(request.sessionToken);
		const posts = await getBookmarkedPosts(
			auth.userId,
			auth.userId,
			request.limit || 20,
			request.offset || 0,
		);

		return {
			posts: posts.map((post) => ({
				id: post.id,
				content: post.content,
				createdAt: toProtoTimestamp(post.createdAt),
				updatedAt: toProtoTimestamp(post.updatedAt),
				author: post.author
					? {
							id: post.author.id,
							username: post.author.username,
							displayName: post.author.displayName,
							avatarUrl: post.author.avatarUrl || undefined,
						}
					: undefined,
				likeCount: post.likeCount,
				commentCount: post.commentCount,
				isLiked: post.isLiked,
			})),
		};
	},
};
