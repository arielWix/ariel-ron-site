// Extract and analyze warmup data structure from a post page

const siteUrl = 'https://www.ronyohananov.com';

async function analyzeWarmupData(slug) {
  console.log(`Fetching: ${siteUrl}/post/${slug}`);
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
    return;
  }

  const warmup = JSON.parse(warmupMatch[1]);

  // Explore the top-level structure
  console.log('Top-level keys:', Object.keys(warmup));

  // Look in appsWarmupData - this is where blog content usually lives
  if (warmup.appsWarmupData) {
    console.log('appsWarmupData keys:', Object.keys(warmup.appsWarmupData));
    for (const [appKey, appData] of Object.entries(warmup.appsWarmupData)) {
      console.log(`\n  App: ${appKey}`);
      if (typeof appData === 'object' && appData !== null) {
        const keys = Object.keys(appData);
        console.log(`  Keys (${keys.length}):`, keys.slice(0, 10).join(', '));

        // Search for post data
        for (const [dataKey, dataVal] of Object.entries(appData)) {
          if (typeof dataVal === 'object' && dataVal !== null) {
            const str = JSON.stringify(dataVal);
            if (str.includes('richContent') || str.includes('plainContent')) {
              console.log(`  ** Found content in key: ${dataKey} (${str.length} chars)`);

              // Try to extract the actual content
              const rcMatch = str.match(/"richContent"\s*:\s*(\{[^]*?"nodes"\s*:\s*\[[^]*?\]\s*\})/);
              if (rcMatch) {
                try {
                  const rc = JSON.parse(rcMatch[1]);
                  console.log(`     richContent nodes: ${rc.nodes?.length}`);
                  if (rc.nodes) {
                    for (const node of rc.nodes.slice(0, 5)) {
                      console.log(`       [${node.type}]`);
                    }
                  }
                } catch {}
              }

              // Look for plainContent
              const pcMatch = str.match(/"plainContent"\s*:\s*"((?:[^"\\]|\\.)*)"/);
              if (pcMatch) {
                const pc = pcMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
                console.log(`     plainContent length: ${pc.length}`);
                console.log(`     plainContent preview: ${pc.substring(0, 300)}`);
              }

              // Find the post object directly
              if (typeof dataVal === 'string') {
                try {
                  const parsed = JSON.parse(dataVal);
                  dumpPostContent(parsed);
                } catch {}
              } else {
                dumpPostContent(dataVal);
              }
              break;
            }
          }
        }
      }
    }
  }
}

function dumpPostContent(obj, path = '', depth = 0) {
  if (depth > 8 || !obj || typeof obj !== 'object') return;

  // Check if this object looks like a blog post
  if (obj.title && (obj.richContent || obj.plainContent)) {
    console.log(`\n  Found post at path: ${path}`);
    console.log(`  Title: ${obj.title}`);
    if (obj.richContent?.nodes) {
      console.log(`  richContent nodes: ${obj.richContent.nodes.length}`);
      // Extract text from nodes
      const texts = [];
      for (const node of obj.richContent.nodes) {
        extractText(node, texts);
      }
      const fullText = texts.join('\n');
      console.log(`  Full text length: ${fullText.length}`);
      console.log(`  Full text preview: ${fullText.substring(0, 500)}`);
    }
    if (typeof obj.plainContent === 'string') {
      console.log(`  plainContent length: ${obj.plainContent.length}`);
      console.log(`  plainContent preview: ${obj.plainContent.substring(0, 300)}`);
    }
    return;
  }

  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === 'object' && val !== null) {
      dumpPostContent(val, `${path}.${key}`, depth + 1);
    }
  }
}

function extractText(node, texts) {
  if (node.textData?.text) {
    texts.push(node.textData.text);
  }
  if (node.nodes) {
    for (const child of node.nodes) {
      extractText(child, texts);
    }
  }
}

await analyzeWarmupData('בורקס-בשר-משפחתי-מעוצב');
