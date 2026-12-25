/** Turns uploaded documents into text the model can read. */
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|yaml|yml|html?|css|js|ts|jsx|tsx|sql|svg)$/i;

function decodeXml(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

const textRuns = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}(?: [^>]*)?>([^<]*)</${tag}>`, 'g'))].map((match) => decodeXml(match[1]));

async function extractDocx(data: ArrayBuffer) {
  const { default: jsZip } = await import('jszip');
  const zip = await jsZip.loadAsync(data);
  const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';

  return xml
    .split('</w:p>')
    .map((paragraph) => textRuns(paragraph, 'w:t').join(''))
    .filter(Boolean)
    .join('\n');
}

async function extractXlsx(data: ArrayBuffer) {
  const { default: jsZip } = await import('jszip');
  const zip = await jsZip.loadAsync(data);
  const sharedXml = (await zip.file('xl/sharedStrings.xml')?.async('string')) ?? '';
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((item) => textRuns(item[1], 't').join(''));

  const sheets = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const output: string[] = [];

  for (const name of sheets) {
    const xml = await zip.file(name)!.async('string');
    output.push(`# ${name.slice(name.lastIndexOf('/') + 1, -4)}`);

    for (const row of xml.matchAll(/<row\b[^>]*?>([\s\S]*?)<\/row>/g)) {
      const cells = [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, attributes, body = '']) => {
        if (/t="inlineStr"/.test(attributes)) {
          return textRuns(body, 't').join('');
        }

        const value = textRuns(body, 'v')[0] ?? '';

        return /t="s"/.test(attributes) ? (shared[Number(value)] ?? '') : value;
      });

      output.push(cells.join('\t'));
    }
  }

  return output.join('\n');
}

async function extractPdf(data: ArrayBuffer) {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const document = await getDocumentProxy(new Uint8Array(data.slice(0)));
  const { text } = await extractText(document, { mergePages: true });

  return text;
}

/** Returns undefined for files without readable text (images, fonts, media). */
export async function extractFileText(name: string, data: ArrayBuffer): Promise<string | undefined> {
  try {
    if (TEXT_EXTENSIONS.test(name)) {
      return new TextDecoder().decode(data);
    }

    if (/\.docx$/i.test(name)) {
      return await extractDocx(data);
    }

    if (/\.xlsx$/i.test(name)) {
      return await extractXlsx(data);
    }

    if (/\.pdf$/i.test(name)) {
      return await extractPdf(data);
    }
  } catch (error) {
    console.warn(`Could not read text from ${name}`, error);
  }

  return undefined;
}
