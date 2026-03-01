// Extract full post content from warmup data

const siteUrl = 'https://www.ronyohananov.com';

async function extractPostContent(slug) {
  const res = await fetch(`${siteUrl}/post/${encodeURIComponent(slug)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();

  const warmupMatch = html.match(/id="wix-warmup-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!warmupMatch) return null;

  const warmup = JSON.parse(warmupMatch[1]);
  const posts = warmup.appsWarmupData?.dataBinding?.dataStore?.recordsByCollectionId?.['Blog/Posts'];
  if (!posts) return null;

  // Find the post by slug
  for (const [id, post] of Object.entries(posts)) {
    if (post.slug === slug) {
      console.log(`Found post: ${post.title}`);
      console.log(`ID: ${id}`);
      console.log(`Has richContent: ${Boolean(post.richContent)}`);
      console.log(`Has plainContent: ${Boolean(post.plainContent)}`);

      if (post.richContent?.nodes) {
        const html = richContentToHtml(post.richContent);
        const text = richContentToText(post.richContent);
        console.log(`\nrichContent nodes: ${post.richContent.nodes.length}`);
        console.log(`HTML length: ${html.length}`);
        console.log(`Text length: ${text.length}`);
        console.log(`\n--- HTML Preview ---`);
        console.log(html.substring(0, 1000));
        console.log(`\n--- Plain Text Preview ---`);
        console.log(text.substring(0, 500));
        return { id, title: post.title, richContent: post.richContent, html, text };
      }

      if (post.plainContent) {
        console.log(`plainContent length: ${post.plainContent.length}`);
        console.log(`plainContent preview: ${post.plainContent.substring(0, 500)}`);
      }

      return post;
    }
  }

  console.log('Post not found by slug. Available posts:');
  for (const [id, post] of Object.entries(posts)) {
    console.log(`  ${post.slug} - ${post.title}`);
  }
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
      return inner ? `<p>${inner}</p>` : '';
    }
    case 'HEADING': {
      const level = node.headingData?.level || 2;
      const inner = node.nodes?.map(inlineToHtml).join('') || '';
      return inner ? `<h${level}>${inner}</h${level}>` : '';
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
      const alt = node.imageData?.altText || '';
      if (src) {
        const fullUrl = src.startsWith('http') ? src : `https://static.wixstatic.com/media/${src}`;
        return `<img src="${fullUrl}" alt="${alt}" class="w-full rounded-lg" />`;
      }
      return '';
    }
    case 'DIVIDER':
      return '<hr />';
    case 'BLOCKQUOTE': {
      const inner = node.nodes?.map(n => nodeToHtml(n)).join('') || '';
      return `<blockquote>${inner}</blockquote>`;
    }
    case 'LIST_ITEM': {
      return node.nodes?.map(n => nodeToHtml(n)).join('') || '';
    }
    default:
      if (node.nodes) {
        return node.nodes.map(n => nodeToHtml(n)).filter(Boolean).join('\n');
      }
      return '';
  }
}

function listItemToHtml(node) {
  if (node.nodes) {
    return node.nodes.map(n => {
      if (n.type === 'PARAGRAPH') {
        return n.nodes?.map(inlineToHtml).join('') || '';
      }
      return nodeToHtml(n);
    }).join('');
  }
  return '';
}

function inlineToHtml(node) {
  if (node.textData) {
    let text = node.textData.text || '';
    const decs = node.textData.decorations || [];
    for (const dec of decs) {
      if (dec.type === 'BOLD') text = `<strong>${text}</strong>`;
      if (dec.type === 'ITALIC') text = `<em>${text}</em>`;
      if (dec.type === 'UNDERLINE') text = `<u>${text}</u>`;
      if (dec.type === 'LINK') text = `<a href="${dec.linkData?.link?.url || '#'}">${text}</a>`;
    }
    return text;
  }
  return '';
}

function richContentToText(rc) {
  if (!rc?.nodes) return '';
  const texts = [];
  for (const node of rc.nodes) {
    extractText(node, texts);
  }
  return texts.join('\n');
}

function extractText(node, texts) {
  if (node.textData?.text) texts.push(node.textData.text);
  if (node.nodes) {
    for (const child of node.nodes) {
      extractText(child, texts);
    }
  }
}

const result = await extractPostContent('בורקס-בשר-משפחתי-מעוצב');
if (result?.html) {
  console.log('\n\n=== FULL HTML CONTENT ===');
  console.log(result.html);
}
