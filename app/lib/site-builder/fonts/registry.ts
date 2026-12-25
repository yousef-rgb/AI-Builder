import googleFonts from './google-fonts.json';

export type FontScript = 'arabic' | 'latin' | 'both';

export interface SiteFont {
  family: string;
  script: FontScript;
  weight: string;
  style: 'normal' | 'italic';

  /** Name used inside the generated project (served from /fonts/site/). */
  fileName: string;

  /** URL of the font inside this app, used to copy it into a project. */
  url: string;
}

export const PROJECT_FONT_DIR = 'public/fonts/site';
export const PROJECT_FONT_URL = '/fonts/site/';

const WEIGHTS: Record<string, number> = {
  thin: 100,
  extralight: 200,
  ultralight: 200,
  light: 300,
  regular: 400,
  book: 400,
  medium: 500,
  semibold: 600,
  demibold: 600,
  bold: 700,
  extrabold: 800,
  ultrabold: 800,
  black: 900,
  heavy: 900,
};

export function parseFontFile(path: string, url: string): SiteFont {
  const segments = path.split('/');
  const original = segments.pop()!;
  const folder = segments.pop();
  const extension = original.slice(original.lastIndexOf('.'));

  let stem = original.slice(0, -extension.length);

  let weight = '400';
  let style: SiteFont['style'] = 'normal';

  if (/italic/i.test(stem)) {
    style = 'italic';
    stem = stem.replace(/[-_ ]?italic/i, '');
  }

  if (/\[[^\]]*wght[^\]]*\]|variable/i.test(stem)) {
    weight = '100 900';
    stem = stem.replace(/\[[^\]]*\]|[-_ ]?variable(font)?([-_ ]wght)?/gi, '');
  } else {
    const match = stem.match(/[-_ ](\d{3}|[A-Za-z]+)$/);
    const token = match?.[1].toLowerCase();
    const parsed = token ? (/^\d{3}$/.test(token) ? Number(token) : WEIGHTS[token]) : undefined;

    if (match && parsed) {
      weight = String(parsed);
      stem = stem.slice(0, -match[0].length);
    }
  }

  const family =
    stem
      .replace(/[-_]+/g, ' ')
      .replace(/["'\\<>{};]/g, '')
      .trim() || 'Custom Font';

  const slug = original
    .slice(0, -extension.length)
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

  const script: FontScript = folder === 'arabic' || folder === 'latin' ? folder : 'both';

  return { family, script, weight, style, fileName: `${slug || 'font'}${extension.toLowerCase()}`, url };
}

const localFiles = import.meta.glob('/app/assets/site-fonts/**/*.{woff2,woff,ttf,otf}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const localFonts: SiteFont[] = Object.entries(localFiles).map(([path, url]) => parseFontFile(path, url));

export const googleFontCatalog = googleFonts as {
  arabic: { family: string; category: string; weights: number[] }[];
  latin: { family: string; category: string; weights: number[] }[];
};

function describeGoogle(list: { family: string; category: string }[]) {
  const groups = new Map<string, string[]>();

  for (const { family, category } of list) {
    groups.set(category, [...(groups.get(category) ?? []), family]);
  }

  return [...groups].map(([category, families]) => `  ${category}: ${families.join(', ')}`).join('\n');
}

export function describeFonts(local: SiteFont[] = localFonts) {
  const sections: string[] = [];

  if (local.length > 0) {
    const lines = local.map(
      (font) =>
        `  "${font.family}" [${font.script}] weight ${font.weight} ${font.style}: ${PROJECT_FONT_URL}${font.fileName}`,
    );

    sections.push(
      `SITE FONTS (owned by this site; prefer them; declare with @font-face, font-display: swap, using exactly these URLs. The files are copied into ${PROJECT_FONT_DIR}/ automatically, so never create them):\n${lines.join('\n')}`,
    );
  }

  sections.push(
    `GOOGLE FONTS WITH ARABIC SUPPORT (load from fonts.googleapis.com):\n${describeGoogle(googleFontCatalog.arabic)}`,
  );
  sections.push(`GOOGLE LATIN FONTS:\n${describeGoogle(googleFontCatalog.latin)}`);

  return sections.join('\n\n');
}
