const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');
const excluded = new Set([
    '.git',
    '.vercel',
    '.vscode',
    'api',
    'deployment-assets',
    'firebase-functions',
    'netlify',
    'node_modules',
    'public',
    'scripts',
    'tests',
    'test-results',
    'uploads'
]);
const excludedFiles = new Set([
    '.env',
    '.env.example',
    'db.json',
    'Excel-import-sinov-5-mahsulot.xlsx',
    'package.json',
    'package-lock.json',
    'server.js',
    'vercel.json'
]);

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (excluded.has(entry.name) || excludedFiles.has(entry.name)) continue;

    const source = path.join(root, entry.name);
    const destination = path.join(output, entry.name);
    fs.cpSync(source, destination, { recursive: true });
}

const packagedUploads = path.join(root, 'deployment-assets', 'uploads');
fs.cpSync(packagedUploads, path.join(output, 'uploads'), { recursive: true });

const liveUploads = path.join(root, 'uploads');
if (fs.existsSync(liveUploads)) {
    fs.cpSync(liveUploads, path.join(output, 'uploads'), { recursive: true });
}
