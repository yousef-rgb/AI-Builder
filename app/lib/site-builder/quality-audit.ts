/** Fast static checks on a generated site. Each finding must be actionable and rarely wrong. */
export function auditSite(files: Record<string, string>, assets: string[] = []) {
  const issues: string[] = [];
  const entries = Object.entries(files).filter(([path]) => !/(^|\/)(node_modules|dist|build|\.next)\//.test(path));
  const markup = entries.filter(([path]) => /\.(html|jsx|tsx|vue|svelte|astro)$/.test(path));

  if (markup.length === 0) {
    return issues;
  }

  const source = entries
    .filter(([path]) => /\.(html|jsx?|tsx?|vue|svelte|astro|css|scss|json)$/.test(path))
    .map(([, content]) => content)
    .join('\n');

  for (const [path, content] of entries.filter(([path]) => /(^|\/)index\.html$/.test(path))) {
    if (!/<meta[^>]+name=["']viewport["']/i.test(content)) {
      issues.push(`${path}: add a viewport meta tag.`);
    }

    if (!/<title>\s*\S/i.test(content)) {
      issues.push(`${path}: add a page title.`);
    }

    if (!/<meta[^>]+name=["']description["']/i.test(content)) {
      issues.push(`${path}: add a meta description.`);
    }

    if (!/<html[^>]+lang=/i.test(content)) {
      issues.push(`${path}: set lang on <html>.`);
    }
  }

  const arabic = markup.reduce((count, [, content]) => count + (content.match(/[\u0621-\u064A]/g)?.length ?? 0), 0);

  if (arabic > 80 && !/\bdir\s*=\s*\{?\s*["'`{]?\s*rtl|\.dir\s*=|direction\s*:\s*rtl|["']rtl["']/i.test(source)) {
    issues.push('The site has Arabic content but never sets dir="rtl".');
  }

  for (const [path, content] of markup) {
    const unlabelled = [...content.matchAll(/<img\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].filter(
      ([tag]) => !/\balt\s*=|\{\s*\.\.\./.test(tag),
    );

    if (unlabelled.length > 0) {
      issues.push(`${path}: ${unlabelled.length} <img> without alt text.`);
    }

    if (/lorem ipsum/i.test(content)) {
      issues.push(`${path}: replace the lorem ipsum placeholder text.`);
    }

    if (/href\s*=\s*["']#["']/.test(content)) {
      issues.push(`${path}: links with href="#" go nowhere.`);
    }
  }

  const unused = assets.filter((asset) => !source.includes(asset.slice(asset.lastIndexOf('/') + 1)));

  if (unused.length > 0) {
    issues.push(`Attached files not used on the site: ${unused.join(', ')}. Use them, or say why not.`);
  }

  for (const [path, content] of entries.filter(([path]) => /\.(js|ts|mjs|cjs)$/.test(path))) {
    if (/\.(query|execute|prepare|exec)\(\s*`(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{/i.test(content)) {
      issues.push(`${path}: SQL is built by string interpolation; use parameterized queries.`);
    }

    if (/["'`](sk-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16})["'`]/.test(content)) {
      issues.push(`${path}: a secret key is hardcoded; read it from an environment variable.`);
    }
  }

  return issues;
}
