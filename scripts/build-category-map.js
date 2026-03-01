/**
 * Build category-posts mapping from scraped_recipes.json
 * Output: src/data/scraped-data.json (processed, smaller, with category-post associations)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const raw = JSON.parse(readFileSync(join(projectRoot, 'scraped_recipes.json'), 'utf-8'));

// Build name → slug mapping from v3_categories
const nameToSlug = {};
const slugToLabel = {};
for (const cat of raw.v3_categories || []) {
  nameToSlug[cat.label] = cat.slug;
  slugToLabel[cat.slug] = cat.label;
}

// Also build from category_id_to_name + sitemap slug mapping
// category_names_from_sitemap: slug → display_name
const sitemapSlugToName = raw.category_names_from_sitemap || {};
for (const [slug, name] of Object.entries(sitemapSlugToName)) {
  if (!slugToLabel[slug]) {
    slugToLabel[slug] = name;
  }
}

// Build reverse: name → slugs (from all sources)
const categoryIdToName = raw.category_id_to_name || {};
// v3_categories maps label → slug already done
// For old API names, try to find matching v3 slug
for (const [, name] of Object.entries(categoryIdToName)) {
  if (!nameToSlug[name]) {
    // Try to find a matching sitemap slug
    for (const [slug, sitemapName] of Object.entries(sitemapSlugToName)) {
      if (sitemapName === name || sitemapName.includes(name) || name.includes(sitemapName)) {
        nameToSlug[name] = slug;
        break;
      }
    }
  }
}

// Build category slug → post slugs mapping
const categoryPostsMap = {}; // slug → { label, postSlugs[] }

// Process all posts
const processedPosts = raw.posts.map(post => {
  const postCategories = [];

  for (const cat of (post.categories || [])) {
    const catName = cat.name;
    let slug = nameToSlug[catName];

    if (!slug) {
      // Try to find by checking v3_categories labels
      const v3Match = (raw.v3_categories || []).find(v =>
        v.label === catName || v.label.includes(catName) || catName.includes(v.label)
      );
      if (v3Match) {
        slug = v3Match.slug;
        nameToSlug[catName] = slug;
      }
    }

    if (slug) {
      postCategories.push({ name: catName, slug });

      if (!categoryPostsMap[slug]) {
        categoryPostsMap[slug] = {
          label: slugToLabel[slug] || catName,
          postSlugs: [],
        };
      }
      categoryPostsMap[slug].postSlugs.push(post.slug);
    }
  }

  return {
    id: post.id || '',
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt || post.content || '',
    coverImage: post.images?.[0]?.url || '',
    publishedDate: post.date_published || post.lastmod || '',
    categories: postCategories,
    viewCount: post.view_count || 0,
    likeCount: post.like_count || 0,
    timeToRead: post.time_to_read_minutes || 0,
  };
});

// Build categories list with post counts
const categoriesList = [];
for (const [slug, data] of Object.entries(categoryPostsMap)) {
  categoriesList.push({
    label: data.label,
    slug,
    postCount: data.postSlugs.length,
  });
}
categoriesList.sort((a, b) => b.postCount - a.postCount);

// Add cover images from v3_categories to existing categories
for (const cat of (raw.v3_categories || [])) {
  if (categoryPostsMap[cat.slug]) {
    const existing = categoriesList.find(c => c.slug === cat.slug);
    if (existing) {
      existing.coverImage = cat.cover_image;
    }
  }
  // Skip categories with no posts mapped - they would show as empty
}

// Build separate content file from full-content.json
const fullContentPath = join(projectRoot, 'src/data/full-content.json');
let fullContentMap = {};
let contentCount = 0;
try {
  const rawContent = JSON.parse(readFileSync(fullContentPath, 'utf-8'));
  for (const [slug, content] of Object.entries(rawContent)) {
    if (content && !content.startsWith('ERROR:')) {
      fullContentMap[slug] = content;
      contentCount++;
    }
  }
  console.log(`Full content available for ${contentCount} posts`);
} catch {
  console.log('No full-content.json found');
}

// Write posts-content.json separately (slug -> HTML content)
writeFileSync(
  join(projectRoot, 'src/data/posts-content.json'),
  JSON.stringify(fullContentMap)
);
console.log(`Wrote posts-content.json (${Math.round(JSON.stringify(fullContentMap).length / 1024)}KB)`);

// Main data file: posts WITHOUT full content (only excerpts for listings)
const output = {
  posts: processedPosts,
  categories: categoriesList,
  categoryPostsMap,
};

mkdirSync(join(projectRoot, 'src/data'), { recursive: true });
writeFileSync(
  join(projectRoot, 'src/data/scraped-data.json'),
  JSON.stringify(output, null, 0) // compact for smaller file size
);

console.log(`Processed ${processedPosts.length} posts`);
console.log(`Processed ${categoriesList.length} categories`);
console.log(`Category-posts mappings: ${Object.keys(categoryPostsMap).length}`);

// Show top 10 categories by post count
console.log('\nTop 10 categories:');
categoriesList.slice(0, 10).forEach(c => {
  console.log(`  ${c.label} (${c.slug}): ${c.postCount} posts`);
});

// Show unmatched categories
const unmatchedPosts = processedPosts.filter(p => p.categories.length === 0);
console.log(`\nPosts without matched categories: ${unmatchedPosts.length}`);
