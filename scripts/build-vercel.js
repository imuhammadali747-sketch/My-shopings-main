const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');
const reactBuild = path.join(root, 'dist');
const includeReact = process.argv.includes('--react');

if (includeReact) {
    execFileSync(process.execPath, [
        path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
        'build',
        '--config',
        path.join(root, 'vite.config.mjs')
    ], {
        cwd: root,
        stdio: 'inherit'
    });
}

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

if (includeReact) {
    excluded.add('dist');
    excluded.add('react');
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (excluded.has(entry.name) || excludedFiles.has(entry.name)) continue;

    const source = path.join(root, entry.name);
    const destination = path.join(output, entry.name);
    fs.cpSync(source, destination, { recursive: true });
}

if (includeReact) {
    for (const entry of fs.readdirSync(reactBuild, { withFileTypes: true })) {
        fs.cpSync(
            path.join(reactBuild, entry.name),
            path.join(output, entry.name),
            { recursive: true }
        );
    }
}

const packagedUploads = path.join(root, 'deployment-assets', 'uploads');
fs.cpSync(packagedUploads, path.join(output, 'uploads'), { recursive: true });

const liveUploads = path.join(root, 'uploads');
if (fs.existsSync(liveUploads)) {
    fs.cpSync(liveUploads, path.join(output, 'uploads'), { recursive: true });
}
