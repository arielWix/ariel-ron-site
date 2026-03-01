// Check if post content is server-side rendered in the HTML

const siteUrl = 'https://www.ronyohananov.com';
const targetSlug = 'בורקס-בשר-משפחתי-מעוצב';

async function main() {
  const res = await fetch(`${siteUrl}/post/${encodeURIComponent(targetSlug)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    }
  });
  const html = await res.text();

  // Search for known content from the excerpt
  // We know the excerpt starts with: "קוראי הבלוג הוותיקים שלי כבר מזמן לא מסננים נוזלים מהבשר"
  const knownText = 'קוראי הבלוג הוותיקים';
  let idx = 0;
  let count = 0;
  while ((idx = html.indexOf(knownText, idx)) !== -1) {
    count++;
    const start = Math.max(0, idx - 50);
    const end = Math.min(html.length, idx + 500);
    console.log(`\n[${count}] Found at index ${idx}`);
    console.log('Context:', html.substring(start, end).replace(/\n/g, ' ').substring(0, 600));
    idx += knownText.length;
  }
  console.log(`\nTotal occurrences: ${count}`);

  // Also search for unique words that might be in the recipe instructions
  // but NOT in the excerpt
  const searchTerms = ['קורנפלור', 'מילוי', 'פסיפס'];
  for (const term of searchTerms) {
    let i = 0;
    let c = 0;
    while ((i = html.indexOf(term, i)) !== -1) {
      c++;
      if (c <= 2) {
        const s = Math.max(0, i - 50);
        const e = Math.min(html.length, i + 200);
        console.log(`\n"${term}" [${c}] at ${i}:`);
        console.log(html.substring(s, e).replace(/\n/g, ' ').substring(0, 300));
      }
      i += term.length;
    }
    console.log(`"${term}" total: ${c}`);
  }

  // Look for any <p> or <span> tags with Hebrew content in the main article area
  // Find the post content area by looking for data-hook attributes
  const postContentMatch = html.match(/data-hook="post-content"[^>]*>([\s\S]{200,}?)(?=<\/div>)/);
  if (postContentMatch) {
    console.log('\n=== Found post-content div ===');
    console.log('Length:', postContentMatch[1].length);
    console.log('Preview:', postContentMatch[1].substring(0, 500));
  }

  // Look for rich content viewer
  const richViewerMatch = html.match(/class="[^"]*rich-content[^"]*"[^>]*>([\s\S]{200,}?)(?=<\/div>)/);
  if (richViewerMatch) {
    console.log('\n=== Found rich-content div ===');
    console.log('Length:', richViewerMatch[1].length);
  }

  // Find large text blocks that might be the recipe content
  // Look for paragraphs with Hebrew text
  const paragraphs = html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g);
  let hebrewParagraphs = [];
  for (const match of paragraphs) {
    const text = match[1].replace(/<[^>]*>/g, '').trim();
    if (text.length > 50 && /[\u0590-\u05FF]/.test(text)) {
      hebrewParagraphs.push({ length: text.length, preview: text.substring(0, 100) });
    }
  }
  console.log(`\n=== Hebrew paragraphs (>50 chars): ${hebrewParagraphs.length} ===`);
  for (const p of hebrewParagraphs.slice(0, 10)) {
    console.log(`  [${p.length} chars] ${p.preview}`);
  }

  // Look for spans with data-hook="richContent"
  const spans = html.matchAll(/<span[^>]*>([^<]{100,})<\/span>/g);
  let contentSpans = [];
  for (const match of spans) {
    if (/[\u0590-\u05FF]/.test(match[1])) {
      contentSpans.push({ length: match[1].length, preview: match[1].substring(0, 100) });
    }
  }
  console.log(`\n=== Hebrew spans (>100 chars): ${contentSpans.length} ===`);
  for (const s of contentSpans.slice(0, 10)) {
    console.log(`  [${s.length} chars] ${s.preview}`);
  }
}

await main();
