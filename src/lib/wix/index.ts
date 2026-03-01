import { posts } from '@wix/blog';
import type { BlogPost, BlogCategory, PaginatedPosts } from './types';

const POSTS_PER_PAGE = 24;

// --- Scraped data layer (primary data source) ---

interface ScrapedPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content?: string;
  coverImage: string;
  publishedDate: string;
  categories: Array<{ name: string; slug: string }>;
  viewCount: number;
  likeCount: number;
  timeToRead: number;
}

interface ScrapedCategory {
  label: string;
  slug: string;
  postCount: number;
  coverImage?: string;
}

interface ScrapedData {
  posts: ScrapedPost[];
  categories: ScrapedCategory[];
  categoryPostsMap: Record<string, { label: string; postSlugs: string[] }>;
}

let cachedScrapedData: ScrapedData | null = null;
let cachedContentMap: Record<string, string> | null = null;

async function loadScrapedData(): Promise<ScrapedData> {
  if (cachedScrapedData) return cachedScrapedData;
  try {
    const { default: data } = await import('../../data/scraped-data.json');
    cachedScrapedData = data as unknown as ScrapedData;
    return cachedScrapedData;
  } catch {
    return { posts: [], categories: [], categoryPostsMap: {} };
  }
}

async function loadContentMap(): Promise<Record<string, string>> {
  if (cachedContentMap) return cachedContentMap;
  try {
    const { default: data } = await import('../../data/posts-content.json');
    cachedContentMap = data as Record<string, string>;
    return cachedContentMap;
  } catch {
    return {};
  }
}

async function getPostContent(slug: string): Promise<string> {
  const contentMap = await loadContentMap();
  return contentMap[slug] || '';
}

/**
 * Fetch paginated blog posts
 * Uses Wix API with scraped data fallback
 */
export async function getPosts(page: number = 1, limit: number = POSTS_PER_PAGE): Promise<PaginatedPosts> {
  try {
    const result = await posts.queryPosts()
      .descending('lastPublishedDate')
      .limit(limit)
      .find();

    const items = result.items ?? [];
    const total = (result as any).totalCount ?? items.length;

    if (items.length > 0) {
      return {
        posts: items.map(reshapeWixPost),
        totalCount: total,
        currentPage: page,
        totalPages: Math.ceil(total / limit),
      };
    }
  } catch (error) {
    console.error('Wix Blog API unavailable, using scraped data:', error);
  }

  return getScrapedPosts(page, limit);
}

/**
 * Fetch a single post by slug
 */
export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
  try {
    const result = await posts.getPostBySlug(slug);
    if (result.post) {
      return reshapeWixPost(result.post);
    }
  } catch (error) {
    console.error('Wix Blog API unavailable for slug lookup:', error);
  }

  return getScrapedPostBySlug(slug);
}

/**
 * Search posts by query string
 */
export async function searchPosts(query: string, page: number = 1, limit: number = POSTS_PER_PAGE): Promise<PaginatedPosts> {
  const data = await loadScrapedData();
  const lowerQuery = query.toLowerCase();
  const filtered = data.posts.filter(p =>
    p.title.toLowerCase().includes(lowerQuery) ||
    p.excerpt.toLowerCase().includes(lowerQuery)
  );

  const start = (page - 1) * limit;
  const sliced = filtered.slice(start, start + limit);

  return {
    posts: sliced.map(scrapedToPost),
    totalCount: filtered.length,
    currentPage: page,
    totalPages: Math.ceil(filtered.length / limit),
  };
}

/**
 * Get posts by category slug
 */
export async function getPostsByCategory(
  categorySlug: string,
  page: number = 1,
  limit: number = POSTS_PER_PAGE
): Promise<PaginatedPosts & { categoryLabel: string }> {
  const data = await loadScrapedData();
  const categoryData = data.categoryPostsMap[categorySlug];

  if (!categoryData) {
    return { posts: [], totalCount: 0, currentPage: page, totalPages: 0, categoryLabel: categorySlug };
  }

  const postSlugsSet = new Set(categoryData.postSlugs);
  const matchedPosts = data.posts.filter(p => postSlugsSet.has(p.slug));

  const start = (page - 1) * limit;
  const sliced = matchedPosts.slice(start, start + limit);

  return {
    posts: sliced.map(scrapedToPost),
    totalCount: matchedPosts.length,
    currentPage: page,
    totalPages: Math.ceil(matchedPosts.length / limit),
    categoryLabel: categoryData.label,
  };
}

/**
 * Get all categories with post counts
 */
export async function getCategories(): Promise<BlogCategory[]> {
  const data = await loadScrapedData();
  return data.categories.map(cat => ({
    id: cat.slug,
    label: cat.label,
    slug: cat.slug,
    postCount: cat.postCount,
  }));
}

// --- Transform Wix API post to BlogPost ---

function reshapeWixPost(post: posts.Post): BlogPost {
  const coverImage = (post.media?.wixMedia as any)?.image ?? '';
  const pubDate = post.lastPublishedDate
    ? new Date(post.lastPublishedDate).toISOString()
    : post.firstPublishedDate
      ? new Date(post.firstPublishedDate).toISOString()
      : '';

  return {
    id: post._id ?? '',
    title: post.title ?? '',
    slug: post.slug ?? '',
    excerpt: post.excerpt ?? '',
    content: post.richContent?.nodes ? JSON.stringify(post.richContent.nodes) : '',
    coverImage,
    publishedDate: pubDate,
    categories: [],
    viewCount: 0,
    likeCount: 0,
    timeToRead: 0,
  };
}

// --- Scraped data helpers ---

function scrapedToPost(item: ScrapedPost, content?: string): BlogPost {
  return {
    id: item.id || item.slug,
    title: item.title,
    slug: item.slug,
    excerpt: item.excerpt,
    content: content || item.excerpt,
    coverImage: item.coverImage,
    publishedDate: item.publishedDate,
    categories: item.categories.map(c => ({
      id: c.slug,
      label: c.name,
      slug: c.slug,
    })),
    viewCount: item.viewCount,
    likeCount: item.likeCount,
    timeToRead: item.timeToRead,
  };
}

async function getScrapedPosts(page: number, limit: number): Promise<PaginatedPosts> {
  const data = await loadScrapedData();
  const start = (page - 1) * limit;
  const sliced = data.posts.slice(start, start + limit);

  return {
    posts: sliced.map(scrapedToPost),
    totalCount: data.posts.length,
    currentPage: page,
    totalPages: Math.ceil(data.posts.length / limit),
  };
}

async function getScrapedPostBySlug(slug: string): Promise<BlogPost | null> {
  const data = await loadScrapedData();
  const item = data.posts.find(p => p.slug === slug);
  if (!item) return null;
  const content = await getPostContent(slug);
  return scrapedToPost(item, content);
}
