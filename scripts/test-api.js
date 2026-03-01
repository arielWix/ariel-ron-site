// Test fetching full post content from Wix API
const slug = 'בורקס-בשר-משפחתי-מעוצב';

async function testSinglePostAPI() {
  // Try the post slug endpoint with rich content
  const urls = [
    `https://www.ronyohananov.com/_api/communities-blog-node-api/_api/posts?offset=0&size=1&fieldsets=RICH_CONTENT`,
    `https://www.ronyohananov.com/_api/communities-blog-node-api/_api/posts?offset=0&size=1&fieldsets=RICH_CONTENT,URL`,
    `https://www.ronyohananov.com/_api/communities-blog-node-api/v3/posts?offset=0&size=1&fieldsets=RICH_CONTENT`,
  ];

  for (const url of urls) {
    console.log('\n=== Trying:', url.split('?')[1], '===');
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      if (!res.ok) {
        console.log('Status:', res.status);
        continue;
      }
      const data = await res.json();
      const post = data.posts?.[0];
      if (!post) {
        console.log('No posts returned');
        continue;
      }
      console.log('Title:', post.title);
      console.log('Keys:', Object.keys(post).join(', '));
      if (post.richContent) {
        const rc = JSON.stringify(post.richContent);
        console.log('richContent length:', rc.length);
        console.log('richContent nodes:', post.richContent.nodes?.length);
        // Show first few nodes
        if (post.richContent.nodes) {
          for (const node of post.richContent.nodes.slice(0, 5)) {
            console.log('  Node type:', node.type, 'text:', JSON.stringify(node).substring(0, 200));
          }
        }
      }
      if (post.plainContent) {
        console.log('plainContent length:', post.plainContent.length);
        console.log('plainContent:', post.plainContent.substring(0, 300));
      }
      if (post.content) {
        console.log('content length:', post.content.length);
      }
    } catch (e) {
      console.log('Error:', e.message);
    }
  }
}

// Also try the v3 single post endpoint
async function testV3PostBySlug() {
  console.log('\n=== Trying v3 getPostBySlug ===');
  try {
    const res = await fetch(
      `https://www.ronyohananov.com/_api/communities-blog-node-api/v3/posts/slugs/${encodeURIComponent(slug)}?fieldsets=RICH_CONTENT`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    console.log('Status:', res.status);
    if (res.ok) {
      const data = await res.json();
      const post = data.post || data;
      console.log('Keys:', Object.keys(post).join(', '));
      if (post.richContent) {
        console.log('richContent nodes:', post.richContent.nodes?.length);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

// Try the feed/posts endpoint which might have full content
async function testFeedPosts() {
  console.log('\n=== Trying /_api/communities-blog-node-api/_api/posts with all fieldsets ===');
  try {
    const res = await fetch(
      `https://www.ronyohananov.com/_api/communities-blog-node-api/_api/posts?offset=0&size=1&fieldsets=RICH_CONTENT&fieldsets=URL&fieldsets=METRICS`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (res.ok) {
      const data = await res.json();
      const post = data.posts?.[0];
      if (post) {
        console.log('Title:', post.title);
        console.log('Keys:', Object.keys(post).join(', '));
        if (post.richContent) {
          const rc = JSON.stringify(post.richContent);
          console.log('richContent total length:', rc.length, 'chars');
          console.log('richContent nodes count:', post.richContent.nodes?.length);
          // Print full richContent to see the structure
          if (post.richContent.nodes) {
            const textNodes = post.richContent.nodes.filter(n =>
              n.type === 'PARAGRAPH' || n.type === 'HEADING'
            );
            console.log('Text nodes:', textNodes.length);
            for (const node of textNodes.slice(0, 10)) {
              const text = node.nodes?.map(n => n.textData?.text || '').join('') || '';
              console.log(`  [${node.type}] ${text.substring(0, 100)}`);
            }
          }
        }
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

await testSinglePostAPI();
await testV3PostBySlug();
await testFeedPosts();
