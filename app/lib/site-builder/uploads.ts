import { extractFileText } from './extract-text';

export const UPLOAD_LIMITS = {
  MAX_FILES: 20,
  MAX_FILE_BYTES: 10 * 1024 * 1024,
  MAX_TOTAL_BYTES: 40 * 1024 * 1024,

  /** Text placed in the prompt. The full file is always in the project. */
  MAX_TEXT_PER_FILE: 30_000,
  MAX_TEXT_TOTAL: 90_000,

  /** Images sent to the model to look at; bigger ones are still used as assets. */
  MAX_VISION_BYTES: 3 * 1024 * 1024,
  MAX_VISION_TOTAL: 7 * 1024 * 1024,
};

export const UPLOAD_DIR = 'public/uploads';

const VISION_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const BLOCK = /<bolt_uploads>[\s\S]*?<\/bolt_uploads>/g;

export interface PreparedUpload {
  originalName: string;
  name: string;
  bytes: Uint8Array;
  mediaType: string;
  text?: string;
  forVision: boolean;
}

export function safeUploadName(original: string, taken: Set<string>) {
  const dot = original.lastIndexOf('.');

  const clean = (value: string) =>
    value
      .normalize('NFKC')
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')
      .replace(/^-+|-+$/g, '');

  const stem = clean(dot > 0 ? original.slice(0, dot) : original).slice(0, 80) || 'file';
  const extension = dot > 0 ? clean(original.slice(dot + 1)).toLowerCase() : '';
  const suffix = extension ? `.${extension}` : '';

  let name = stem + suffix;

  for (let index = 2; taken.has(name.toLowerCase()); index++) {
    name = `${stem}-${index}${suffix}`;
  }

  taken.add(name.toLowerCase());

  return name;
}

export async function prepareUploads(files: File[], existingNames: string[] = []) {
  const taken = new Set(existingNames.map((name) => name.toLowerCase()));
  const uploads: PreparedUpload[] = [];
  const rejected: string[] = [];

  let total = 0;
  let vision = 0;

  for (const file of files) {
    if (
      uploads.length >= UPLOAD_LIMITS.MAX_FILES ||
      file.size > UPLOAD_LIMITS.MAX_FILE_BYTES ||
      total + file.size > UPLOAD_LIMITS.MAX_TOTAL_BYTES
    ) {
      rejected.push(file.name);
      continue;
    }

    total += file.size;

    const data = await file.arrayBuffer();

    const forVision =
      VISION_TYPES.includes(file.type) &&
      file.size <= UPLOAD_LIMITS.MAX_VISION_BYTES &&
      vision + file.size <= UPLOAD_LIMITS.MAX_VISION_TOTAL;

    if (forVision) {
      vision += file.size;
    }

    uploads.push({
      originalName: file.name,
      name: safeUploadName(file.name, taken),
      bytes: new Uint8Array(data),
      mediaType: file.type || 'application/octet-stream',
      text: await extractFileText(file.name, data),
      forVision,
    });
  }

  return { uploads, rejected };
}

/** The block appended to the user's message. `saved` is false in discuss mode. */
export function describeUploads(uploads: PreparedUpload[], saved = true) {
  if (uploads.length === 0) {
    return '';
  }

  let budget = UPLOAD_LIMITS.MAX_TEXT_TOTAL;

  const list = uploads.map((upload) => {
    const size = `${Math.max(1, Math.round(upload.bytes.length / 1024))} KB`;
    const where = saved ? `/uploads/${upload.name}` : upload.name;

    return `- ${where} (${upload.mediaType}, ${size})`;
  });

  const contents = uploads.flatMap((upload) => {
    if (upload.text === undefined) {
      return [];
    }

    const limit = Math.max(0, Math.min(UPLOAD_LIMITS.MAX_TEXT_PER_FILE, budget));
    const text = upload.text.slice(0, limit);
    budget -= text.length;

    const note = text.length < upload.text.length ? '\n[truncated: read the file in the project for the rest]' : '';

    // A file must not be able to close the block or forge an action.
    const safe = text.replace(/<(\/?)(bolt_uploads|uploaded_file|boltArtifact|boltAction)/gi, '&lt;$1$2');

    return [`<uploaded_file name="${upload.name}">\n${safe}${note}\n</uploaded_file>`];
  });

  const heading = saved
    ? 'Files I attached, already saved in the project under public/uploads/. Use them in the website:'
    : 'Files I attached:';

  return `\n\n<bolt_uploads>\n${heading}\n${list.join('\n')}${contents.length ? `\n\n${contents.join('\n')}` : ''}\n</bolt_uploads>`;
}

/** For display: the block becomes a short list of names. */
export function summarizeUploadBlocks(message: string) {
  return message.replace(BLOCK, (block) => {
    const names = [...block.matchAll(/^- (?:\/uploads\/)?(.+?) \([^()]*, \d+ KB\)$/gm)].map((match) => match[1]);

    return names.length ? `📎 ${names.join(' · ')}` : '';
  });
}
