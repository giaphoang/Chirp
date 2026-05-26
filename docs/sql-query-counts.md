# SQL Query Counts

This documents the SQL statements issued on initial page load for the current implementation, and the query patterns that were removed.

Assumptions:
- The viewer is logged in.
- `home feed` and `bookmarks` render 10 posts.
- `user profile page` renders `P` posts because `getUserPosts()` is unbounded.
- JWT validation and cookie/session reads do not hit SQL.
- Counts include follow-up client calls from `BookmarkButton` and `FollowButton`.

## Summary

| Surface | Before | After |
|---------|--------|-------|
| Home feed, 10 posts | `43` | `16` |
| Bookmarks, 10 posts | `52` | `16` |
| Profile, another user, 10 posts | `54` | `21` |
| Profile, own user, 10 posts | `51` | `20` |
| Search posts, 50 results, API-side only | `151` | `4` |

## Home Feed (10 posts)

Current total: **16 SQL queries**

Before: **43 SQL queries**

Breakdown:
- `getCurrentUser()`: 1 query
- `getHomeFeed()`: 5 queries
  - 1 query to fetch followed user IDs
  - 1 query to fetch the 10 feed posts
  - 1 batched `likeCount` query
  - 1 batched `commentCount` query
  - 1 batched `isLiked` query
- `BookmarkButton`: 10 queries
  - 1 `getBookmarkStatus()` query per rendered post

Formula:
- `1 + 5 + 10 = 16`

## Bookmarks Page (10 posts)

Current total: **16 SQL queries**

Before: **52 SQL queries**

Breakdown:
- `getCurrentUser()`: 1 query
- `getBookmarkedPosts()`: 5 queries
  - 1 query to fetch bookmarked post IDs
  - 1 query to fetch all 10 post rows
  - 1 batched `likeCount` query
  - 1 batched `commentCount` query
  - 1 batched `isLiked` query
- `BookmarkButton`: 10 queries
  - 1 `getBookmarkStatus()` query per rendered post

Formula:
- `1 + 5 + 10 = 16`

## User Profile Page

The query count depends on how many posts the profile renders.

### Viewing another user's profile

Current total: **`11 + P` SQL queries**

Before: **`14 + 4P` SQL queries**

Breakdown:
- `getUser()`: 5 queries
  - 1 user lookup
  - 1 follower count
  - 1 following count
  - 1 post count
  - 1 `isFollowing` lookup
- `getUserPosts()`: 5 queries
  - 1 username lookup
  - 1 query to fetch all posts
  - 1 batched `likeCount` query
  - 1 batched `commentCount` query
  - 1 batched `isLiked` query
- `getCurrentUser()`: 1 query
- `getFollowerCount()` / `getFollowingCount()`: 0 queries
  - The page now reuses the counts already returned by `getUser()`
- `FollowButton`: 0 queries
  - The page now reuses `getUser().isFollowing`
- `BookmarkButton`: `P` queries
  - 1 `getBookmarkStatus()` query per rendered post

Formula:
- `5 + 5 + 1 + P = 11 + P`

Example for 10 posts:
- `11 + 10 = 21`

### Viewing your own profile

Current total: **`10 + P` SQL queries**

Before: **`11 + 4P` SQL queries**

Differences:
- `getUser()` drops to 4 queries because `isFollowing` is skipped for your own user
- `FollowButton` is not rendered
- `getUserPosts()` is still 5 queries due to batched post metrics

Formula:
- `4 + 5 + 1 + P = 10 + P`

Example for 10 posts:
- `10 + 10 = 20`

## Reusable Pattern

The shared anti-pattern was:
- Fetch a list of posts in one query
- Loop over those posts
- Issue separate queries per post for `likeCount`, `commentCount`, and `isLiked`

That pattern should not be reintroduced.

Use the shared utility in [post-metrics.service.ts](/Users/zap/Documents/llm-web-refactoring-test-giaphoang/apps/api/src/services/post-metrics.service.ts:1):
- `getPostMetricsByPostId(postIds, userId)`
- `attachPostMetrics(posts, userId)`

Expected usage shape:

```ts
const posts = await db
	.select({
		id: postsTable.id,
		content: postsTable.content,
		createdAt: postsTable.createdAt,
		updatedAt: postsTable.updatedAt,
		author: {
			id: users.id,
			username: users.username,
			displayName: users.displayName,
			avatarUrl: users.avatarUrl,
		},
	})
	.from(postsTable)
	.leftJoin(users, eq(postsTable.authorId, users.id));

return attachPostMetrics(posts, viewerUserId);
```

What the utility guarantees:
- Post metrics are fetched in constant query count
- Post order is preserved
- Missing metrics default to zero / false
- Duplicate post IDs are deduplicated before metric queries run

## Review Rule

When reviewing any service that returns a list of posts:
- There should be exactly one query for the post rows themselves
- There should not be `await` inside `result.map(...)` for per-post counts or like status
- If a response includes `likeCount`, `commentCount`, or `isLiked`, it should use `attachPostMetrics(...)` unless there is a documented reason not to
- If a caller already has `followerCount`, `followingCount`, or `isFollowing`, the client should reuse that payload instead of making a second request for the same fields

## Services Using The Utility

- [feed.service.ts](/Users/zap/Documents/llm-web-refactoring-test-giaphoang/apps/api/src/services/feed.service.ts:1)
- [posts.service.ts](/Users/zap/Documents/llm-web-refactoring-test-giaphoang/apps/api/src/services/posts.service.ts:1)
- [bookmarks.service.ts](/Users/zap/Documents/llm-web-refactoring-test-giaphoang/apps/api/src/services/bookmarks.service.ts:1)
- [search.service.ts](/Users/zap/Documents/llm-web-refactoring-test-giaphoang/apps/api/src/services/search.service.ts:1)

## Main Sources

- `apps/api/src/services/feed.service.ts`
- `apps/api/src/services/bookmarks.service.ts`
- `apps/api/src/services/users.service.ts`
- `apps/api/src/services/posts.service.ts`
- `apps/api/src/services/follows.service.ts`
- `apps/api/src/services/auth.service.ts`
- `apps/client-user/src/components/posts/BookmarkButton.tsx`
- `apps/client-user/src/components/users/FollowButton.tsx`
- `apps/client-user/src/routes/index.tsx`
- `apps/client-user/src/routes/bookmarks.tsx`
- `apps/client-user/src/routes/users/$username.tsx`
