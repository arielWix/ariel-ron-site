// Try different methods to get full post content from Wix

const testSlug = 'בורקס-בשר-משפחתי-מעוצב';
const siteUrl = 'https://www.ronyohananov.com';

async function tryPageSource() {
  console.log('=== Method 1: Page source with warmup data ===');
  try {
    const res = await fetch(`${siteUrl}/post/${encodeURIComponent(testSlug)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html',
      }
    });
    const html = await res.text();

    // Look for warmupData or serverRenderedData
    const warmupMatch = html.match(/warmupData\s*=\s*({.*?});/s);
    if (warmupMatch) {
      console.log('Found warmupData, length:', warmupMatch[1].length);
    }

    // Look for JSON-LD
    const jsonLdMatch = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    if (jsonLdMatch) {
      console.log('Found JSON-LD');
      const ld = JSON.parse(jsonLdMatch[1]);
      console.log('Type:', ld['@type']);
      if (ld.articleBody) {
        console.log('articleBody length:', ld.articleBody.length);
        console.log('articleBody:', ld.articleBody.substring(0, 500));
      }
    }

    // Look for __NEXT_DATA__ or similar SSR data
    const nextDataMatch = html.match(/__NEXT_DATA__\s*=\s*({.*?})\s*;/s);
    if (nextDataMatch) {
      console.log('Found __NEXT_DATA__');
    }

    // Look for blog post content in any JSON block
    const jsonBlocks = html.matchAll(/"richContent"\s*:\s*(\{[^]*?\})\s*[,}]/g);
    for (const match of jsonBlocks) {
      console.log('Found richContent block, length:', match[1].length);
      break;
    }

    // Look for wix-warmup-data
    const warmupData2 = html.match(/wix-warmup-data[^>]*>(.*?)<\/script>/s);
    if (warmupData2) {
      console.log('Found wix-warmup-data, length:', warmupData2[1].length);
      try {
        const parsed = JSON.parse(warmupData2[1]);
        console.log('Warmup keys:', Object.keys(parsed).join(', '));
      } catch {}
    }

    // Search for any JSON with post content
    const postContentMatch = html.match(/"plainContent"\s*:\s*"([^"]{100,})"/);
    if (postContentMatch) {
      console.log('Found plainContent, length:', postContentMatch[1].length);
      console.log('Sample:', postContentMatch[1].substring(0, 300));
    }

    // Try to find content in the HTML directly
    const bodyMatch = html.match(/<div[^>]*data-hook="post-description"[^>]*>(.*?)<\/div>/s);
    if (bodyMatch) {
      console.log('Found post-description div');
    }

    // Check for server-side rendered content patterns
    console.log('Page size:', html.length);
    console.log('Contains "richContent":', html.includes('richContent'));
    console.log('Contains "plainContent":', html.includes('plainContent'));
    console.log('Contains "articleBody":', html.includes('articleBody'));
    console.log('Contains "warmupData":', html.includes('warmupData'));
    console.log('Contains "wix-warmup-data":', html.includes('wix-warmup-data'));

    // Search for any long Hebrew text blocks (recipe content)
    const hebrewBlocks = html.match(/[\u0590-\u05FF\s]{200,}/g);
    if (hebrewBlocks) {
      console.log('Long Hebrew text blocks found:', hebrewBlocks.length);
      for (const block of hebrewBlocks.slice(0, 3)) {
        console.log('  Block length:', block.length, '- Sample:', block.substring(0, 100));
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

async function tryRSS() {
  console.log('\n=== Method 2: RSS Feed ===');
  try {
    const res = await fetch(`${siteUrl}/blog-feed.xml`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const xml = await res.text();
    // Find the first item with content
    const itemMatch = xml.match(/<item>[\s\S]*?<\/item>/);
    if (itemMatch) {
      const contentMatch = itemMatch[0].match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]>/);
      if (contentMatch) {
        console.log('RSS has full content, length:', contentMatch[1].length);
        console.log('Sample:', contentMatch[1].substring(0, 300));
      }
      const descMatch = itemMatch[0].match(/<description><!\[CDATA\[([\s\S]*?)\]\]>/);
      if (descMatch) {
        console.log('RSS description length:', descMatch[1].length);
      }
    }
    console.log('RSS total size:', xml.length);
    console.log('RSS item count:', (xml.match(/<item>/g) || []).length);
  } catch (e) {
    console.log('Error:', e.message);
  }
}

async function tryBlogAPI_v2() {
  console.log('\n=== Method 3: Blog API v2 with site token ===');
  // First get the site's page source to find any API tokens
  try {
    const pageRes = await fetch(`${siteUrl}/`, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const html = await pageRes.text();

    // Find the instance token
    const instanceMatch = html.match(/instance['"]\s*:\s*['"](.*?)['"]/);
    if (instanceMatch) {
      console.log('Found instance token');
    }

    // Find metaSiteId
    const metaSiteMatch = html.match(/metaSiteId['"]\s*:\s*['"](.*?)['"]/);
    if (metaSiteMatch) {
      console.log('metaSiteId:', metaSiteMatch[1]);
    }

    // Find any authorization tokens
    const authMatch = html.match(/authorization['"]\s*:\s*['"](.*?)['"]/i);
    if (authMatch) {
      console.log('Found auth token');
    }

    // Find clientId
    const clientIdMatch = html.match(/clientId['"]\s*:\s*['"](.*?)['"]/);
    if (clientIdMatch) {
      console.log('clientId:', clientIdMatch[1]);
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

async function tryPostsAPIWithHeaders() {
  console.log('\n=== Method 4: Posts API with browser-like headers ===');
  try {
    // First visit the homepage to get cookies
    const homeRes = await fetch(siteUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html',
      },
      redirect: 'follow',
    });
    const cookies = homeRes.headers.getSetCookie?.() || [];
    const cookieStr = cookies.map(c => c.split(';')[0]).join('; ');

    console.log('Got cookies:', cookieStr.length > 0 ? 'yes' : 'no');

    // Now try the API with cookies
    const apiRes = await fetch(
      `${siteUrl}/_api/communities-blog-node-api/_api/posts?offset=0&size=1&fieldsets=RICH_CONTENT`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'application/json',
          'Cookie': cookieStr,
          'Referer': siteUrl,
        }
      }
    );
    console.log('API status:', apiRes.status);
    if (apiRes.ok) {
      const data = await apiRes.json();
      const post = data.posts?.[0];
      if (post) {
        console.log('Title:', post.title);
        if (post.richContent) {
          console.log('Has richContent with', post.richContent.nodes?.length, 'nodes');
        }
      }
    } else {
      const text = await apiRes.text();
      console.log('Response:', text.substring(0, 200));
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

await tryPageSource();
await tryRSS();
await tryBlogAPI_v2();
await tryPostsAPIWithHeaders();
