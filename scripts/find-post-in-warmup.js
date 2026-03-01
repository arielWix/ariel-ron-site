// Search the ENTIRE warmup + page data for our target post content

const siteUrl = 'https://www.ronyohananov.com';
const targetSlug = 'בורקס-בשר-משפחתי-מעוצב';

async function main() {
  const res = await fetch(`${siteUrl}/post/${encodeURIComponent(targetSlug)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();
  console.log('Page size:', html.length);

  // 1. Look for the slug ANYWHERE in the page
  let idx = 0;
  let count = 0;
  while ((idx = html.indexOf(targetSlug, idx)) !== -1) {
    count++;
    // Show surrounding context
    const start = Math.max(0, idx - 100);
    const end = Math.min(html.length, idx + targetSlug.length + 100);
    const context = html.substring(start, end);
    // Check if this is near richContent
    const nearbyStart = Math.max(0, idx - 5000);
    const nearbyEnd = Math.min(html.length, idx + 5000);
    const nearby = html.substring(nearbyStart, nearbyEnd);
    const hasRC = nearby.includes('richContent');
    console.log(`\n[${count}] Found at index ${idx} (near richContent: ${hasRC})`);
    console.log('Context:', context.replace(/\n/g, ' ').substring(0, 200));
    idx += targetSlug.length;
  }
  console.log(`\nTotal occurrences of slug: ${count}`);

  // 2. Check the "ooi" section
  const warmupMatch = html.match(/id="wix-warmup-data"[^>]*>([\s\S]*?)<\/script>/);
  if (warmupMatch) {
    const warmup = JSON.parse(warmupMatch[1]);

    console.log('\n=== OOI section ===');
    if (warmup.ooi) {
      console.log('OOI keys:', Object.keys(warmup.ooi).join(', '));
      for (const [key, val] of Object.entries(warmup.ooi)) {
        const str = JSON.stringify(val);
        if (str.includes(targetSlug) || str.includes('richContent')) {
          console.log(`\nOOI[${key}] contains slug or richContent, size: ${str.length}`);
          // Dump structure
          if (typeof val === 'object') {
            console.log('Sub-keys:', Object.keys(val).join(', ').substring(0, 200));
          }
        }
      }
    }

    console.log('\n=== Pages section ===');
    if (warmup.pages) {
      const pagesStr = JSON.stringify(warmup.pages);
      console.log('Pages contains slug:', pagesStr.includes(targetSlug));
      console.log('Pages contains richContent:', pagesStr.includes('richContent'));
      console.log('Pages size:', pagesStr.length);
    }

    // 3. The blog app data - check what's at the slug key more carefully
    const BLOG_APP_ID = '14bcded7-0066-7c35-14d7-466cb3f09103';
    const blogAppData = warmup.appsWarmupData?.[BLOG_APP_ID];
    if (blogAppData) {
      console.log('\n=== Blog App Data ===');
      console.log('Keys:', Object.keys(blogAppData).join(', '));
      for (const [key, val] of Object.entries(blogAppData)) {
        console.log(`  ${key}: ${typeof val} = ${JSON.stringify(val).substring(0, 100)}`);
      }
    }

    // 4. Check the 14cc59bc app (was 'initialData')
    const app14cc = warmup.appsWarmupData?.['14cc59bc-f0b7-15b8-e1c7-89ce41d0e0c9'];
    if (app14cc) {
      console.log('\n=== App 14cc (initialData) ===');
      const str = JSON.stringify(app14cc);
      console.log('Size:', str.length);
      console.log('Contains slug:', str.includes(targetSlug));
      console.log('Contains richContent:', str.includes('richContent'));
    }

    // 5. Deep search for the post content - find any object with our slug as title part
    const warmupStr = JSON.stringify(warmup);
    // Look for "בורקס" near "richContent"
    const boreksIdx = warmupStr.indexOf('בורקס בשר');
    if (boreksIdx >= 0) {
      console.log('\n=== Found "בורקס בשר" in warmup ===');
      console.log('Context:', warmupStr.substring(Math.max(0, boreksIdx - 200), boreksIdx + 200));
    }
  }

  // 6. Check for any other script tags with post data
  const scriptMatches = html.matchAll(/<script[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/script>/g);
  for (const match of scriptMatches) {
    const content = match[2];
    if (content.includes('richContent') && content.length > 1000) {
      console.log(`\nScript id="${match[1]}" has richContent, length: ${content.length}`);
    }
  }

  // 7. Also try: look at the first richContent in Blog/Posts that has actual content
  if (warmupMatch) {
    const warmup = JSON.parse(warmupMatch[1]);
    const posts = warmup.appsWarmupData?.dataBinding?.dataStore?.recordsByCollectionId?.['Blog/Posts'];
    if (posts) {
      // Take first post to verify richContent quality
      const firstKey = Object.keys(posts)[0];
      const firstPost = posts[firstKey];
      if (firstPost?.richContent?.nodes) {
        console.log(`\n=== First cached post: ${firstPost.title} ===`);
        console.log(`richContent nodes: ${firstPost.richContent.nodes.length}`);
        const texts = [];
        for (const node of firstPost.richContent.nodes) {
          if (node.textData?.text) texts.push(node.textData.text);
          if (node.nodes) {
            for (const child of node.nodes) {
              if (child.textData?.text) texts.push(child.textData.text);
            }
          }
        }
        console.log(`Full text length: ${texts.join(' ').length}`);
        console.log(`Full text preview: ${texts.join(' ').substring(0, 300)}`);
      }
    }
  }
}

await main();
