/**
 * Retry the remaining failed posts with improved content extraction.
 * These posts have rcv-block elements but the original regex didn't match them.
 * Uses a more robust approach: find the rich-content-viewer container and extract all text content.
 */
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const SITE_URL = 'https://www.ronyohananov.com';

const contentMap = JSON.parse(readFileSync(join(projectRoot, 'src/data/full-content.json'), 'utf-8'));

// Find all error entries AND oversized entries (from previous bad extraction)
const failedSlugs = Object.entries(contentMap)
  .filter(([, v]) => {
    if (typeof v === 'string' && v.startsWith('ERROR:')) return true;
    // Also re-extract the ones that got 600K+ chars (bad extraction)
    if (typeof v === 'string' && v.length > 100000) return true;
    return false;
  })
  .map(([slug]) => slug);

console.log(`Retrying ${failedSlugs.length} posts with improved extraction...`);

async function retryPost(slug) {
  const url = `${SITE_URL}/post/${encodeURIComponent(slug)}`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html',
        'Accept-Language': 'he-IL,he;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      console.log(`  ${slug}: HTTP ${res.status}`);
      return null;
    }

    const html = await res.text();

    // Strategy: Find the rich-content-viewer or content-viewer section
    // and extract content from within it only
    const contentViewerStart = html.indexOf('data-id="content-viewer"');
    if (contentViewerStart === -1) {
      // Try finding the first rcv-block
      const rcvStart = html.indexOf('data-hook="rcv-block');
      if (rcvStart === -1) {
        console.log(`  ${slug}: No content viewer found`);
        return null;
      }
      // Work backwards to find the container
      return extractFromRcvBlocks(html, rcvStart, slug);
    }

    return extractFromContentViewer(html, contentViewerStart, slug);
  } catch (e) {
    console.log(`  ${slug}: Error - ${e.message}`);
    return null;
  }
}

function extractFromContentViewer(html, startIdx, slug) {
  // Find the content viewer section - it contains all rcv-blocks
  // We need to find where it ends. Look for the post footer or next major section.
  const possibleEnds = [
    html.indexOf('data-hook="post-footer"', startIdx),
    html.indexOf('data-hook="post-tags"', startIdx),
    html.indexOf('data-hook="post-actions"', startIdx),
    html.indexOf('class="related-posts"', startIdx),
    html.indexOf('data-hook="comments"', startIdx),
  ].filter(i => i > startIdx);

  const endIdx = possibleEnds.length > 0 ? Math.min(...possibleEnds) : startIdx + 200000;
  const section = html.substring(startIdx, endIdx);

  return extractContentFromSection(section, slug);
}

function extractFromRcvBlocks(html, startIdx, slug) {
  // Find a reasonable end boundary
  const possibleEnds = [
    html.indexOf('data-hook="post-footer"', startIdx),
    html.indexOf('data-hook="post-tags"', startIdx),
    html.indexOf('data-hook="post-actions"', startIdx),
  ].filter(i => i > startIdx);

  const endIdx = possibleEnds.length > 0 ? Math.min(...possibleEnds) : startIdx + 200000;
  const section = html.substring(startIdx, endIdx);

  return extractContentFromSection(section, slug);
}

function extractContentFromSection(section, slug) {
  const parts = [];

  // Extract headings (h2-h6)
  const headings = section.matchAll(/<h([2-6])[^>]*>([\s\S]*?)<\/h\1>/g);
  for (const h of headings) {
    const text = cleanInline(h[2]);
    if (text.trim().length > 1) {
      parts.push({ type: 'heading', level: h[1], content: `<h${h[1]}>${text}</h${h[1]}>`, pos: h.index });
    }
  }

  // Extract paragraphs
  const paragraphs = section.matchAll(/<p[^>]*class="[^"]*"[^>]*>([\s\S]*?)<\/p>/g);
  for (const p of paragraphs) {
    const text = cleanInline(p[1]);
    if (text.trim().length > 5) {
      parts.push({ type: 'paragraph', content: `<p>${text}</p>`, pos: p.index });
    }
  }

  // Extract images from wixstatic
  const images = section.matchAll(/<img[^>]*src="(https:\/\/static\.wixstatic\.com[^"]*)"[^>]*/g);
  for (const img of images) {
    const alt = img[0].match(/alt="([^"]*)"/)?.[1] || '';
    parts.push({ type: 'image', content: `<img src="${img[1]}" alt="${alt}" class="w-full rounded-lg my-4" loading="lazy" />`, pos: img.index });
  }

  // Extract lists
  const lists = section.matchAll(/<(ul|ol)[^>]*>([\s\S]*?)<\/\1>/g);
  for (const ul of lists) {
    const items = [];
    const liMatches = ul[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g);
    for (const li of liMatches) {
      const text = cleanInline(li[1]);
      if (text.trim().length > 1) {
        items.push(`<li>${text}</li>`);
      }
    }
    if (items.length > 0) {
      const tag = ul[1];
      parts.push({ type: 'list', content: `<${tag}>${items.join('')}</${tag}>`, pos: ul.index });
    }
  }

  // Sort by position in the document
  parts.sort((a, b) => a.pos - b.pos);

  if (parts.length > 0) {
    const content = parts.map(p => p.content).join('\n');
    console.log(`  ${slug}: Extracted ${parts.length} elements (${content.length} chars)`);
    return content;
  }

  console.log(`  ${slug}: No content extracted`);
  return null;
}

function cleanInline(html) {
  if (!html) return '';
  // Remove span wrappers
  let text = html.replace(/<span[^>]*>/g, '').replace(/<\/span>/g, '');
  // Remove data attributes and class attributes from remaining tags
  text = text.replace(/\s+(?:data-[a-z-]+|class)="[^"]*"/g, '');
  // Clean entities
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#x27;/g, "'");
  text = text.replace(/&amp;/g, '&');
  return text.trim();
}

// Process all failed posts
let recovered = 0;
for (const slug of failedSlugs) {
  const content = await retryPost(slug);
  if (content) {
    contentMap[slug] = content;
    recovered++;
  }
  await new Promise(r => setTimeout(r, 300));
}

writeFileSync(join(projectRoot, 'src/data/full-content.json'), JSON.stringify(contentMap));

const total = Object.keys(contentMap).length;
const withContent = Object.values(contentMap).filter(v => v && !v.startsWith('ERROR:')).length;
const oversized = Object.values(contentMap).filter(v => typeof v === 'string' && v.length > 100000).length;
console.log(`\nRecovered ${recovered}/${failedSlugs.length} posts`);
console.log(`Total: ${withContent}/${total} posts with content`);
console.log(`Oversized entries remaining: ${oversized}`);
