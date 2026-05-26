import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "../db";

const { likes, comments } = schema;

export interface PostMetrics {
	likeCount: number;
	commentCount: number;
	isLiked: boolean;
}

export const EMPTY_POST_METRICS: PostMetrics = {
	likeCount: 0,
	commentCount: 0,
	isLiked: false,
};

export async function getPostMetricsByPostId(
	postIds: string[],
	userId?: string,
): Promise<Map<string, PostMetrics>> {
	const metrics = new Map<string, PostMetrics>();
	const uniquePostIds = [...new Set(postIds)];

	if (uniquePostIds.length === 0) {
		return metrics;
	}

	for (const postId of uniquePostIds) {
		metrics.set(postId, { ...EMPTY_POST_METRICS });
	}

	const [likeCounts, commentCounts, likedPosts] = await Promise.all([
		db
			.select({
				postId: likes.postId,
				count: sql<number>`count(*)`,
			})
			.from(likes)
			.where(inArray(likes.postId, uniquePostIds))
			.groupBy(likes.postId),
		db
			.select({
				postId: comments.postId,
				count: sql<number>`count(*)`,
			})
			.from(comments)
			.where(inArray(comments.postId, uniquePostIds))
			.groupBy(comments.postId),
		userId
			? db
					.select({
						postId: likes.postId,
					})
					.from(likes)
					.where(and(eq(likes.userId, userId), inArray(likes.postId, uniquePostIds)))
			: Promise.resolve([]),
	]);

	for (const row of likeCounts) {
		if (!row.postId) continue;
		const metric = metrics.get(row.postId);
		if (!metric) continue;
		metric.likeCount = row.count || 0;
	}

	for (const row of commentCounts) {
		const metric = metrics.get(row.postId);
		if (!metric) continue;
		metric.commentCount = row.count || 0;
	}

	for (const row of likedPosts) {
		if (!row.postId) continue;
		const metric = metrics.get(row.postId);
		if (!metric) continue;
		metric.isLiked = true;
	}

	return metrics;
}

export async function attachPostMetrics<T extends { id: string }>(posts: T[], userId?: string) {
	const metricsByPostId = await getPostMetricsByPostId(
		posts.map((post) => post.id),
		userId,
	);

	return posts.map((post) => ({
		...post,
		...(metricsByPostId.get(post.id) ?? EMPTY_POST_METRICS),
	}));
}
