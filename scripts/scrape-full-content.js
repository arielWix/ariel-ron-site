/**
 * Scrape full recipe content from all post pages via SSR HTML.
 * Each Wix blog post page contains server-side rendered content
 * in <p>, <h2>, <ul>/<ol> tags within rich content viewer blocks.
 *
 * Outputs: src/data/full-content.json - mapping of slug -> HTML content
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const SITE_URL = 'https://www.ronyohananov.com';
const CONCURRENCY = 8;
const DELAY_MS = 200; // Delay between batches to be respectful

// Load existing scraped data for slug list
const scrapedData = JSON.parse(readFileSync(join(projectRoot, 'scraped_recipes.json'), 'utf-8'));
const allSlugs = scrapedData.posts.map(p => p.slug);

// Load checkpoint if exists
const checkpointPath = join(projectRoot, 'src/data/full-content.json');
let contentMap = {};
if (existsSync(checkpointPath)) {
  try {
    contentMap = JSON.parse(readFileSync(checkpointPath, 'utf-8'));
    console.log(`Loaded checkpoint with ${Object.keys(contentMap).length} posts already scraped`);
  } catch {}
}

// Filter out already scraped slugs
const remainingSlugs = allSlugs.filter(s => !contentMap[s]);
console.log(`Total posts: ${allSlugs.length}`);
console.log(`Already scraped: ${Object.keys(contentMap).length}`);
console.log(`Remaining: ${remainingSlugs.length}`);

async function extractContentFromPage(slug) {
  const url = `${SITE_URL}/post/${encodeURIComponent(slug)}`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html',
        'Accept-Language': 'he-IL,he;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return { slug, error: `HTTP ${res.status}` };
    }

    const html = await res.text();
    const content = extractRecipeContent(html);

    if (!content || content.length < 50) {
      // Try warmup data as fallback
      const warmupContent = extractFromWarmup(html, slug);
      if (warmupContent && warmupContent.length > (content?.length || 0)) {
        return { slug, html: warmupContent };
      }
      if (content) {
        return { slug, html: content };
      }
      return { slug, error: 'No content found' };
    }

    return { slug, html: content };
  } catch (e) {
    return { slug, error: e.message };
  }
}

function extractRecipeContent(html) {
  // Strategy: Find all rich content viewer blocks and extract text/HTML
  // The content is in elements like:
  // <div data-hook="rcv-block0"> ... <p>...</p> ... </div>
  // Also in <p class="..."><span class="...">text</span></p>

  // Find the main post content area
  // Look for the sequence of rcv-block elements
  const parts = [];

  // Extract all rcv-block content
  const rcvBlocks = html.matchAll(/<div[^>]*data-hook="rcv-block\d+"[^>]*>([\s\S]*?)(?=<div[^>]*data-hook="rcv-block|<\/div><\/div><\/div>)/g);
  for (const match of rcvBlocks) {
    const blockHtml = match[1];
    const cleanedContent = cleanBlock(blockHtml);
    if (cleanedContent) {
      parts.push(cleanedContent);
    }
  }

  if (parts.length > 0) {
    return parts.join('\n');
  }

  // Fallback: extract paragraphs from the post area
  // Look for paragraphs that contain Hebrew text and are in the content area
  // Find content between the post title and the comment/related posts section
  const postStart = html.indexOf('data-hook="rcv-block');
  const postEnd = html.indexOf('data-hook="post-footer"');

  if (postStart > -1) {
    const endIdx = postEnd > postStart ? postEnd : html.indexOf('</article>', postStart);
    const postSection = html.substring(postStart, endIdx > postStart ? endIdx : postStart + 50000);

    return extractContentFromSection(postSection);
  }

  return null;
}

function cleanBlock(blockHtml) {
  // Extract meaningful content from a rich content viewer block

  // Check for images
  const imgMatch = blockHtml.match(/<img[^>]*src="([^"]*(?:wixstatic|static)[^"]*)"[^>]*>/);
  if (imgMatch && !blockHtml.includes('<span')) {
    const src = imgMatch[1];
    const alt = blockHtml.match(/alt="([^"]*)"/)?.[1] || '';
    return `<img src="${src}" alt="${alt}" class="w-full rounded-lg my-4" loading="lazy" />`;
  }

  // Check for paragraphs with text
  const textParts = [];
  const paragraphs = blockHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g);
  for (const p of paragraphs) {
    const text = cleanInlineHtml(p[1]);
    if (text.trim()) {
      textParts.push(`<p>${text}</p>`);
    }
  }

  // Check for headings
  const headings = blockHtml.matchAll(/<h([2-6])[^>]*>([\s\S]*?)<\/h\1>/g);
  for (const h of headings) {
    const text = cleanInlineHtml(h[2]);
    if (text.trim()) {
      textParts.push(`<h${h[1]}>${text}</h${h[1]}>`);
    }
  }

  // Check for list items
  const listItems = blockHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g);
  const items = [];
  for (const li of listItems) {
    const text = cleanInlineHtml(li[1]);
    if (text.trim()) {
      items.push(`<li>${text}</li>`);
    }
  }
  if (items.length > 0) {
    const isOrdered = blockHtml.includes('<ol');
    const tag = isOrdered ? 'ol' : 'ul';
    textParts.push(`<${tag}>${items.join('')}</${tag}>`);
  }

  return textParts.join('\n');
}

function cleanInlineHtml(html) {
  // Keep bold, italic, underline, links
  // Remove everything else
  let text = html;

  // Remove span wrappers but keep content
  text = text.replace(/<span[^>]*class="[^"]*vMus0[^"]*"[^>]*>/g, '');
  text = text.replace(/<span[^>]*>/g, '');
  text = text.replace(/<\/span>/g, '');

  // Clean up HTML entities
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#x27;/g, "'");
  text = text.replace(/&amp;/g, '&');
  text = text.replace(/&lt;/g, '<');
  text = text.replace(/&gt;/g, '>');

  // Keep strong/b, em/i, u, a tags
  // Remove div, section, etc.
  text = text.replace(/<(?!\/?(?:strong|b|em|i|u|a|br)\b)[^>]+>/g, '');

  return text.trim();
}

function extractContentFromSection(section) {
  const parts = [];

  // Extract paragraphs
  const paragraphs = section.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g);
  for (const p of paragraphs) {
    const text = cleanInlineHtml(p[1]);
    if (text.trim().length > 10 && /[\u0590-\u05FF]/.test(text)) {
      parts.push(`<p>${text}</p>`);
    }
  }

  // Extract images
  const images = section.matchAll(/<img[^>]*src="(https:\/\/static\.wixstatic\.com[^"]*)"[^>]*>/g);
  for (const img of images) {
    parts.push(`<img src="${img[1]}" alt="" class="w-full rounded-lg my-4" loading="lazy" />`);
  }

  return parts.join('\n');
}

function extractFromWarmup(html, targetSlug) {
  try {
    const warmupMatch = html.match(/id="wix-warmup-data"[^>]*>([\s\S]*?)<\/script>/);
    if (!warmupMatch) return null;

    const warmup = JSON.parse(warmupMatch[1]);
    const posts = warmup.appsWarmupData?.dataBinding?.dataStore?.recordsByCollectionId?.['Blog/Posts'];
    if (!posts) return null;

    for (const [, post] of Object.entries(posts)) {
      if (post.slug === targetSlug && post.richContent?.nodes) {
        return richContentToHtml(post.richContent);
      }
    }
  } catch {}
  return null;
}

function richContentToHtml(rc) {
  if (!rc?.nodes) return '';
  return rc.nodes.map(nodeToHtml).filter(Boolean).join('\n');
}

function nodeToHtml(node) {
  switch (node.type) {
    case 'PARAGRAPH': {
      const inner = node.nodes?.map(inlineToHtml).join('') || '';
      return inner.trim() ? `<p>${inner}</p>` : '';
    }
    case 'HEADING': {
      const level = node.headingData?.level || 2;
      const inner = node.nodes?.map(inlineToHtml).join('') || '';
      return inner.trim() ? `<h${level}>${inner}</h${level}>` : '';
    }
    case 'BULLETED_LIST': {
      const items = node.nodes?.map(listItemToHtml).filter(Boolean) || [];
      return items.length ? `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>` : '';
    }
    case 'ORDERED_LIST': {
      const items = node.nodes?.map(listItemToHtml).filter(Boolean) || [];
      return items.length ? `<ol>${items.map(i => `<li>${i}</li>`).join('')}</ol>` : '';
    }
    case 'IMAGE': {
      const src = node.imageData?.image?.src?.url || '';
      if (src) {
        const fullUrl = src.startsWith('http') ? src : `https://static.wixstatic.com/media/${src}`;
        return `<img src="${fullUrl}" alt="" class="w-full rounded-lg my-4" loading="lazy" />`;
      }
      return '';
    }
    case 'DIVIDER':
      return '<hr />';
    default:
      return node.nodes?.map(nodeToHtml).filter(Boolean).join('\n') || '';
  }
}

function listItemToHtml(node) {
  return node.nodes?.map(n => {
    if (n.type === 'PARAGRAPH') return n.nodes?.map(inlineToHtml).join('') || '';
    return nodeToHtml(n);
  }).join('') || '';
}

function inlineToHtml(node) {
  if (!node.textData) return '';
  let text = node.textData.text || '';
  const decs = node.textData.decorations || [];
  for (const dec of decs) {
    if (dec.type === 'BOLD') text = `<strong>${text}</strong>`;
    if (dec.type === 'ITALIC') text = `<em>${text}</em>`;
  }
  return text;
}

// Save checkpoint every N posts
function saveCheckpoint() {
  writeFileSync(checkpointPath, JSON.stringify(contentMap));
  const scraped = Object.keys(contentMap).length;
  const withContent = Object.values(contentMap).filter(v => v && !v.startsWith('ERROR:')).length;
  console.log(`\nCheckpoint saved: ${scraped}/${allSlugs.length} posts (${withContent} with content)`);
}

// Process posts in batches
async function processBatch(slugs) {
  const results = await Promise.all(slugs.map(extractContentFromPage));
  for (const result of results) {
    if (result.html) {
      contentMap[result.slug] = result.html;
    } else {
      contentMap[result.slug] = `ERROR: ${result.error}`;
    }
  }
}

// Main loop
const startTime = Date.now();
let processed = 0;

for (let i = 0; i < remainingSlugs.length; i += CONCURRENCY) {
  const batch = remainingSlugs.slice(i, i + CONCURRENCY);
  await processBatch(batch);
  processed += batch.length;

  const elapsed = (Date.now() - startTime) / 1000;
  const rate = processed / elapsed;
  const remaining = (remainingSlugs.length - processed) / rate;

  process.stdout.write(`\r${processed}/${remainingSlugs.length} (${rate.toFixed(1)}/s, ~${Math.ceil(remaining / 60)}min remaining)`);

  // Save checkpoint every 50 posts
  if (processed % 50 === 0 || i + CONCURRENCY >= remainingSlugs.length) {
    saveCheckpoint();
  }

  // Small delay to be respectful
  if (i + CONCURRENCY < remainingSlugs.length) {
    await new Promise(r => setTimeout(r, DELAY_MS));
  }
}

// Final save
saveCheckpoint();

const total = Object.keys(contentMap).length;
const withContent = Object.values(contentMap).filter(v => v && !v.startsWith('ERROR:')).length;
const errors = Object.values(contentMap).filter(v => v?.startsWith('ERROR:')).length;

console.log(`\nDone. ${withContent}/${total} posts have content, ${errors} errors`);
console.log(`Total time: ${((Date.now() - startTime) / 1000).toFixed(0)}s`);
