import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JavaScriptObfuscator from 'javascript-obfuscator';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const demoPkgDir = path.join(rootDir, 'demo-package');
const zipPath = path.join(demoPkgDir, 'SOP-Wireframe-Demo.zip');

const run = (cmd, args, cwd = rootDir) => {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
};

// Conservative settings: real obstruction (renamed identifiers, encoded
// strings) without control-flow flattening or dead-code injection, which are
// the transforms most likely to break a large bundle (echarts/recharts on
// the frontend, express/jsonwebtoken on the backend) or blow up build time.
const obfuscate = (code) =>
  JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    stringArray: true,
    stringArrayEncoding: ['base64'],
    stringArrayThreshold: 0.75,
    selfDefending: false,
    disableConsoleOutput: false,
    numbersToExpressions: false,
    simplify: true,
  }).getObfuscatedCode();

const obfuscateFile = (filePath) => {
  const before = fs.readFileSync(filePath, 'utf-8');
  const after = obfuscate(before);
  fs.writeFileSync(filePath, after);
};

run('npm', ['run', 'build:frontend']);
run('npm', ['run', 'bundle:backend']);

const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sop-demo-zip-'));
const appDir = path.join(stageRoot, 'SOP-Wireframe-Demo');

try {
  fs.mkdirSync(path.join(appDir, 'backend', 'dist'), { recursive: true });
  fs.cpSync(path.join(rootDir, 'frontend', 'dist'), path.join(appDir, 'frontend', 'dist'), { recursive: true });
  fs.copyFileSync(path.join(rootDir, 'backend', 'dist', 'index.js'), path.join(appDir, 'backend', 'dist', 'index.js'));
  fs.copyFileSync(path.join(demoPkgDir, 'launch.js'), path.join(appDir, 'launch.js'));
  fs.copyFileSync(path.join(demoPkgDir, 'Start Demo.bat'), path.join(appDir, 'Start Demo.bat'));

  // ── Harden: obfuscate the backend bundle and the frontend's own app
  // chunk (not the third-party library chunks, which are large and whose
  // obfuscation buys little while adding real risk of breakage). ──────────
  console.log('Obfuscating backend bundle...');
  obfuscateFile(path.join(appDir, 'backend', 'dist', 'index.js'));

  const assetsDir = path.join(appDir, 'frontend', 'dist', 'assets');
  const appChunks = fs.readdirSync(assetsDir).filter((f) => /^index-[^.]+\.js$/.test(f));
  for (const chunk of appChunks) {
    console.log(`Obfuscating frontend chunk ${chunk}...`);
    obfuscateFile(path.join(assetsDir, chunk));
  }

  if (fs.existsSync(zipPath)) {
    try {
      execFileSync('unzip', ['-q', '-o', zipPath, 'SOP-Wireframe-Demo/runtime/*', '-d', stageRoot], {
        stdio: 'ignore',
      });
    } catch {
      // runtime/node.exe is optional if not in prior zip
    }
  }

  const tmpZip = path.join(stageRoot, 'SOP-Wireframe-Demo.zip');
  run('zip', ['-r', '-q', tmpZip, 'SOP-Wireframe-Demo'], stageRoot);
  fs.copyFileSync(tmpZip, zipPath);
  console.log(`Built ${zipPath}`);
} finally {
  fs.rmSync(stageRoot, { recursive: true, force: true });
}
