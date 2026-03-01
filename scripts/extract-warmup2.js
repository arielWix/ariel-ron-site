// Explore warmup data thoroughly for full post content

const siteUrl = 'https://www.ronyohananov.com';

async function main() {
  const slug = 'בורקס-בשר-משפחתי-מעוצב';
  const res = await fetch(`${siteUrl}/post/${encodeURIComponent(slug)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();

  const warmupMatch = html.match(/id="wix-warmup-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!warmupMatch) {
    console.log('No warmup data');
    return;
  }

  const warmup = JSON.parse(warmupMatch[1]);

  // 1. Check dataBinding.dataStore
  const dataStore = warmup.appsWarmupData?.dataBinding?.dataStore;
  if (dataStore) {
    console.log('=== dataStore ===');
    console.log('Keys:', Object.keys(dataStore).join(', ').substring(0, 200));

    for (const [collection, records] of Object.entries(dataStore)) {
      if (typeof records === 'object') {
        const str = JSON.stringify(records);
        if (str.includes('richContent') || str.includes(slug)) {
          console.log(`\nCollection: ${collection}`);
          console.log('Size:', str.length);

          if (Array.isArray(records)) {
            console.log('Array length:', records.length);
            for (const record of records.slice(0, 2)) {
              if (typeof record === 'object') {
                console.log('Record keys:', Object.keys(record).join(', '));
                if (record.richContent) {
                  console.log('*** Has richContent ***');
                  const rc = record.richContent;
                  if (typeof rc === 'string') {
                    try {
                      const parsed = JSON.parse(rc);
                      console.log('richContent nodes:', parsed.nodes?.length);
                      printContent(parsed);
                    } catch {
                      console.log('richContent (string) length:', rc.length);
                      console.log('Preview:', rc.substring(0, 500));
                    }
                  } else if (rc.nodes) {
                    console.log('richContent nodes:', rc.nodes.length);
                    printContent(rc);
                  }
                }
                if (record.plainContent) {
                  console.log('plainContent length:', record.plainContent.length);
                  console.log('plainContent preview:', record.plainContent.substring(0, 300));
                }
              }
            }
          } else {
            console.log('Type:', typeof records);
            // Might be an object with post IDs as keys
            const keys = Object.keys(records);
            console.log('Keys count:', keys.length, 'First keys:', keys.slice(0, 3).join(', '));
            for (const key of keys.slice(0, 2)) {
              const record = records[key];
              if (typeof record === 'object' && record !== null) {
                console.log(`\n  Record ${key}:`);
                console.log('  Keys:', Object.keys(record).join(', '));
                if (record.richContent) {
                  console.log('  *** Has richContent ***');
                  const rc = typeof record.richContent === 'string' ? JSON.parse(record.richContent) : record.richContent;
                  console.log('  Nodes:', rc.nodes?.length);
                  printContent(rc);
                }
              }
            }
          }
        }
      }
    }
  }

  // 2. Also check for raw JSON-LD or other structured data
  const allJsonLd = html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  for (const match of allJsonLd) {
    try {
      const ld = JSON.parse(match[1]);
      if (ld.articleBody) {
        console.log('\n=== JSON-LD articleBody ===');
        console.log('Length:', ld.articleBody.length);
        console.log('Preview:', ld.articleBody.substring(0, 500));
      }
    } catch {}
  }

  // 3. Check dataBinding schemas for the content path
  const schemas = warmup.appsWarmupData?.dataBinding?.schemas;
  if (schemas) {
    const str = JSON.stringify(schemas);
    if (str.includes('richContent')) {
      // Find which collection has richContent
      for (const [name, schema] of Object.entries(schemas)) {
        const s = JSON.stringify(schema);
        if (s.includes('richContent')) {
          console.log(`\nSchema with richContent: ${name}`);
          if (schema.fields) {
            const fieldNames = Object.keys(schema.fields);
            console.log('Fields:', fieldNames.join(', '));
          }
        }
      }
    }
  }

  // 4. Search the ENTIRE warmup for richContent with actual nodes
  const warmupStr = JSON.stringify(warmup);
  const rcMatches = warmupStr.match(/"richContent"\s*:\s*\{[^{}]*"nodes"\s*:\s*\[/g);
  if (rcMatches) {
    console.log('\n=== richContent with nodes occurrences:', rcMatches.length, '===');
  }

  // 5. Find the actual post data - search by title
  const titleToFind = 'בורקס';
  const titleIdx = warmupStr.indexOf(titleToFind);
  if (titleIdx >= 0) {
    console.log(`\nFound title at index ${titleIdx}`);
    console.log('Context:', warmupStr.substring(Math.max(0, titleIdx - 200), titleIdx + 200));
  }
}

function printContent(richContent) {
  if (!richContent?.nodes) return;
  const texts = [];
  for (const node of richContent.nodes) {
    extractText(node, texts);
  }
  const fullText = texts.join('\n');
  console.log('  Full text length:', fullText.length);
  console.log('  Full text preview:', fullText.substring(0, 500));
}

function extractText(node, texts) {
  if (node.textData?.text) texts.push(node.textData.text);
  if (node.nodes) {
    for (const child of node.nodes) {
      extractText(child, texts);
    }
  }
}

await main();
