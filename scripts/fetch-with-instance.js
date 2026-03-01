// Fetch full content using instance token from the site

const siteUrl = 'https://www.ronyohananov.com';

async function getInstanceToken() {
  console.log('Fetching instance token from homepage...');
  const res = await fetch(siteUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();

  // Find instance token
  const instanceMatch = html.match(/["']instance["']\s*:\s*["'](.*?)["']/);
  if (instanceMatch) {
    console.log('Found instance token, length:', instanceMatch[1].length);
    return instanceMatch[1];
  }

  // Try alternative patterns
  const altMatch = html.match(/instance=([^&"'\s]+)/);
  if (altMatch) {
    console.log('Found instance token (alt), length:', altMatch[1].length);
    return altMatch[1];
  }

  console.log('No instance token found');
  return null;
}

async function fetchPostsWithInstance(instance, offset = 0, size = 1) {
  const url = `${siteUrl}/_api/communities-blog-node-api/_api/posts?offset=${offset}&size=${size}&fieldsets=RICH_CONTENT`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'Accept': 'application/json',
      'instance': instance,
    }
  });

  if (!res.ok) {
    // Try with Authorization header
    const res2 = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'application/json',
        'Authorization': instance,
      }
    });
    if (!res2.ok) {
      console.log('Both instance and Authorization headers failed');
      console.log('Status:', res.status, res2.status);
      return null;
    }
    return res2.json();
  }
  return res.json();
}

async function fetchFromWarmupData(slug) {
  console.log(`\nFetching warmup data for: ${slug}`);
  const res = await fetch(`${siteUrl}/post/${encodeURIComponent(slug)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();

  // Extract wix-warmup-data
  const warmupMatch = html.match(/id="wix-warmup-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!warmupMatch) {
    console.log('No warmup data found');
    return null;
  }

  const warmup = JSON.parse(warmupMatch[1]);

  // Search for post data in warmup
  // The warmup data has nested structure - search recursively for richContent
  const found = findInObject(warmup, 'richContent');
  if (found) {
    console.log('Found richContent with', found.nodes?.length, 'nodes');
  }

  const plainContent = findInObject(warmup, 'plainContent');
  if (plainContent) {
    console.log('Found plainContent, length:', plainContent.length);
    console.log('Content preview:', plainContent.substring(0, 500));
    return { richContent: found, plainContent };
  }

  return null;
}

function findInObject(obj, key, depth = 0) {
  if (depth > 15 || !obj || typeof obj !== 'object') return null;
  if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') return obj[key];
  for (const k of Object.keys(obj)) {
    const result = findInObject(obj[k], key, depth + 1);
    if (result !== null) return result;
  }
  return null;
}

// Test
const instance = await getInstanceToken();

if (instance) {
  console.log('\nTrying API with instance token...');
  const data = await fetchPostsWithInstance(instance);
  if (data?.posts?.[0]) {
    const post = data.posts[0];
    console.log('Title:', post.title);
    console.log('Has richContent:', Boolean(post.richContent));
    console.log('Has plainContent:', Boolean(post.plainContent));
    if (post.richContent?.nodes) {
      console.log('richContent nodes:', post.richContent.nodes.length);
    }
    if (post.plainContent) {
      console.log('plainContent length:', post.plainContent.length);
      console.log('plainContent preview:', post.plainContent.substring(0, 300));
    }
  }
}

// Also test warmup extraction for specific post
const warmupResult = await fetchFromWarmupData('בורקס-בשר-משפחתי-מעוצב');
if (warmupResult?.plainContent) {
  console.log('\n=== SUCCESS: Full content available via warmup data ===');
  console.log('Content length:', warmupResult.plainContent.length);
}
