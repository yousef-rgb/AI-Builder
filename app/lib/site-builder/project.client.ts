/** Browser-side glue between the site builder and the project files. */
import { localFonts, PROJECT_FONT_DIR, PROJECT_FONT_URL } from './fonts/registry';
import { auditSite } from './quality-audit';
import { UPLOAD_DIR, type PreparedUpload } from './uploads';
import { workbenchStore } from '~/lib/stores/workbench';
import { WORK_DIR } from '~/utils/constants';
import { extractRelativePath } from '~/utils/diff';

export function existingUploadNames() {
  const prefix = `${WORK_DIR}/${UPLOAD_DIR}/`;

  return Object.keys(workbenchStore.files.get())
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length));
}

export async function saveUploads(uploads: PreparedUpload[]) {
  await workbenchStore.queueProjectMutation(async () => {
    for (const upload of uploads) {
      await workbenchStore.createFile(`${WORK_DIR}/${UPLOAD_DIR}/${upload.name}`, upload.bytes);
    }
  });
}

function textFiles() {
  return Object.fromEntries(
    Object.entries(workbenchStore.files.get()).flatMap(([path, file]) =>
      file?.type === 'file' && !file.isBinary ? [[extractRelativePath(path), file.content]] : [],
    ),
  );
}

/** Copies the site's own fonts that the generated code references into the project. */
export async function syncProjectFonts() {
  const source = Object.values(textFiles()).join('\n');
  const existing = workbenchStore.files.get();

  const needed = localFonts.filter(
    (font) =>
      source.includes(PROJECT_FONT_URL + font.fileName) &&
      !existing[`${WORK_DIR}/${PROJECT_FONT_DIR}/${font.fileName}`],
  );

  for (const font of needed) {
    const response = await fetch(font.url);

    if (!response.ok) {
      throw new Error(`Could not load font ${font.fileName}`);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    await workbenchStore.queueProjectMutation(async () => {
      await workbenchStore.createFile(`${WORK_DIR}/${PROJECT_FONT_DIR}/${font.fileName}`, bytes);
    });
  }

  return needed.length;
}

export function reviewProject() {
  const issues = auditSite(
    textFiles(),
    existingUploadNames().map((name) => `/uploads/${name}`),
  );

  // Never hide a build or preview error behind quality advice.
  if (issues.length === 0 || workbenchStore.actionAlert.get()) {
    return;
  }

  workbenchStore.actionAlert.set({
    type: 'quality',
    source: 'quality',
    title: 'Quality check',
    description: issues.join('\n'),
    content: issues.map((issue) => `- ${issue}`).join('\n'),
  });
}
