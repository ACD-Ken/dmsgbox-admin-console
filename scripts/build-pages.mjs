import { constants } from 'node:fs';
import { copyFile, lstat, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pagesFiles = [
  'index.html',
  'pending-approvals.html',
  'privacy-policy.html',
  'reset-password.html',
  'simple-login.html',
];

const repositoryDirectory = fileURLToPath(new URL('../', import.meta.url));
const outputDirectory = process.argv[2]
  ? resolve(process.argv[2])
  : join(repositoryDirectory, 'dist');

for (const filename of ['maintenance.html', 'privacy-policy.html']) {
  const source = await lstat(join(repositoryDirectory, filename));
  if (!source.isFile()) {
    throw new Error(`Pages source must be a regular file: ${filename}`);
  }
}

// Refuse an existing output directory so stale files can never be uploaded.
await mkdir(outputDirectory);
for (const filename of pagesFiles) {
  await copyFile(
    join(repositoryDirectory, filename === 'privacy-policy.html' ? filename : 'maintenance.html'),
    join(outputDirectory, filename),
    constants.COPYFILE_EXCL,
  );
}

console.log(`Built ${pagesFiles.length} Pages files in ${outputDirectory}`);
