// Extract full post content from warmup data

const siteUrl = 'https://www.ronyohananov.com';
const BLOG_APP_ID = '14bcded7-0066-7c35-14d7-466cb3f09103';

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
  const blogData = warmup.appsWarmupData?.[BLOG_APP_ID];

  if (!blogData) return null;

  // Get the data keyed by slug
  const postData = blogData[slug];
  if (!postData) {
    // Try URL-encoded slug
    for (const [key, val] of Object.entries(blogData)) {
      if (decodeURIComponent(key) === slug || key === slug) {
        return analyzePostData(val, slug);
      }
    }
    return null;
  }

  return analyzePostData(postData, slug);
}

function analyzePostData(data, slug) {
  console.log(`\n=== Post: ${slug} ===`);
  console.log('Type:', typeof data);

  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      console.log('String data (not JSON), length:', data.length);
      console.log('Preview:', data.substring(0, 200));
      return null;
    }
  }

  if (typeof data === 'object' && data !== null) {
    console.log('Keys:', Object.keys(data).join(', '));

    // Check if it's a blog post directly
    if (data.richContent?.nodes) {
      return extractFromRichContent(data);
    }

    // Search deeper
    const result = findPostContent(data);
    if (result) return result;

    // Dump the entire structure for inspection
    const str = JSON.stringify(data);
    console.log('Total size:', str.length);

    // Search for richContent pattern
    if (str.includes('richContent')) {
      console.log('Contains richContent - searching...');
      const parts = str.split('"richContent"');
      console.log('richContent occurrences:', parts.length - 1);
    }

    // Just dump first 2000 chars
    console.log('Data preview:', JSON.stringify(data, null, 2).substring(0, 2000));
  }

  return null;
}

function findPostContent(obj, depth = 0) {
  if (depth > 10 || !obj || typeof obj !== 'object') return null;

  if (obj.richContent?.nodes) {
    return extractFromRichContent(obj);
  }

  for (const val of Object.values(obj)) {
    const result = findPostContent(val, depth + 1);
    if (result) return result;
  }

  return null;
}

function extractFromRichContent(obj) {
  const nodes = obj.richContent.nodes;
  console.log('richContent nodes:', nodes.length);

  const texts = [];
  const htmlParts = [];

  for (const node of nodes) {
    processNode(node, texts, htmlParts);
  }

  const plainText = texts.join('\n');
  const htmlContent = htmlParts.join('\n');

  console.log('Plain text length:', plainText.length);
  console.log('HTML length:', htmlContent.length);
  console.log('Plain text preview:', plainText.substring(0, 500));

  return { plainText, htmlContent, richContent: obj.richContent };
}

function processNode(node, texts, htmlParts) {
  switch (node.type) {
    case 'PARAGRAPH': {
      const text = getNodeText(node);
      if (text) {
        texts.push(text);
        htmlParts.push(`<p>${text}</p>`);
      }
      break;
    }
    case 'HEADING': {
      const text = getNodeText(node);
      const level = node.headingData?.level || 2;
      if (text) {
        texts.push(text);
        htmlParts.push(`<h${level}>${text}</h${level}>`);
      }
      break;
    }
    case 'BULLETED_LIST':
    case 'ORDERED_LIST': {
      const tag = node.type === 'ORDERED_LIST' ? 'ol' : 'ul';
      const items = [];
      if (node.nodes) {
        for (const item of node.nodes) {
          const text = getNodeText(item);
          if (text) {
            items.push(text);
            texts.push('• ' + text);
          }
        }
      }
      htmlParts.push(`<${tag}>${items.map(i => `<li>${i}</li>`).join('')}</${tag}>`);
      break;
    }
    case 'IMAGE': {
      const src = node.imageData?.image?.src?.url || node.imageData?.src?.url || '';
      if (src) {
        htmlParts.push(`<img src="https://static.wixstatic.com/media/${src}" alt="" />`);
      }
      break;
    }
    case 'VIDEO': {
      htmlParts.push('<!-- video -->');
      break;
    }
    case 'DIVIDER': {
      htmlParts.push('<hr />');
      break;
    }
    default: {
      // Recurse into children
      if (node.nodes) {
        for (const child of node.nodes) {
          processNode(child, texts, htmlParts);
        }
      }
    }
  }
}

function getNodeText(node) {
  if (node.textData?.text) return node.textData.text;
  if (!node.nodes) return '';
  return node.nodes.map(n => getNodeText(n)).join('');
}

// Test with the specific post
const result = await extractPostContent('בורקס-בשר-משפחתי-מעוצב');
if (result) {
  console.log('\n=== SUCCESS ===');
  console.log('Got full content with', result.plainText.length, 'chars of text');
  console.log('And', result.htmlContent.length, 'chars of HTML');
}
