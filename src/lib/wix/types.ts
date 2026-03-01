export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  publishedDate: string;
  categories: BlogCategory[];
  viewCount?: number;
  likeCount?: number;
  timeToRead?: number;
}

export interface BlogCategory {
  id: string;
  label: string;
  slug: string;
  postCount?: number;
}

export interface PaginatedPosts {
  posts: BlogPost[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
}
