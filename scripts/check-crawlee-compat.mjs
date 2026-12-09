import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const projectRoot = path.resolve(import.meta.dirname, '..');
const strict = process.argv.includes('--strict');
const expectedVersion = '4.0.0';
const expectedLicense = 'Apache-2.0';
const failures = [];
const warnings = [];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function packagePath(packageName) {
  return path.join(projectRoot, 'node_modules', ...packageName.split('/'), 'package.json');
}

function versionTuple(value) {
  const match = String(value).match(/^(\d+)\.(\d+)\.(\d+)/);
  return match ? match.slice(1).map(Number) : null;
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function minimumNodeVersion(range) {
  const match = String(range ?? '').match(/>=\s*(\d+\.\d+\.\d+)/);
  return match ? versionTuple(match[1]) : null;
}

const projectPackage = readJson(path.join(projectRoot, 'package.json'));
const lockfile = readJson(path.join(projectRoot, 'package-lock.json'));
const nodeVersion = versionTuple(process.versions.node);
const requiredProjectNode = minimumNodeVersion(projectPackage.engines?.node);

for (const packageName of ['crawlee', '@crawlee/http-client', '@crawlee/types']) {
  const declaredVersion = projectPackage.dependencies?.[packageName];
  if (declaredVersion !== expectedVersion) {
    failures.push(`${packageName} must be an exact ${expectedVersion} production dependency (found ${declaredVersion ?? 'missing'})`);
  }

  const lockEntry = lockfile.packages?.[`node_modules/${packageName}`];
  if (lockEntry?.version !== expectedVersion) {
    failures.push(`${packageName} lockfile entry must resolve to ${expectedVersion} (found ${lockEntry?.version ?? 'missing'})`);
  }

  const manifestPath = packagePath(packageName);
  if (!fs.existsSync(manifestPath)) {
    failures.push(`${packageName} is not installed; run npm ci before compatibility checking`);
    continue;
  }

  const manifest = readJson(manifestPath);
  if (manifest.version !== expectedVersion) {
    failures.push(`${packageName} installation is ${manifest.version}, expected ${expectedVersion}`);
  }
  if (manifest.license !== expectedLicense) {
    failures.push(`${packageName} license is ${manifest.license ?? 'missing'}, expected ${expectedLicense}`);
  }
}

const crawleeManifest = readJson(packagePath('crawlee'));
const crawleeNodeMinimum = minimumNodeVersion(crawleeManifest.engines?.node);
if (!crawleeNodeMinimum) {
  failures.push('crawlee does not declare a readable Node.js minimum version');
} else if (compareVersions(nodeVersion, crawleeNodeMinimum) < 0) {
  failures.push(`current Node ${process.versions.node} is below Crawlee's minimum ${crawleeManifest.engines.node}`);
}

if (requiredProjectNode && compareVersions(nodeVersion, requiredProjectNode) < 0) {
  warnings.push(`current Node ${process.versions.node} is below CyberKiwi's project requirement ${projectPackage.engines.node}`);
}

const publicApiEntry = fs.readFileSync(path.join(projectRoot, 'server.ts'), 'utf8');
if (/\bcrawlee\b/i.test(publicApiEntry)) {
  failures.push('public server.ts must not import or initialize Crawlee; keep crawling in a separate worker');
}

const browserPackages = ['playwright', 'puppeteer'].filter((packageName) => fs.existsSync(packagePath(packageName)));
if (browserPackages.length > 0) {
  warnings.push(`browser runtime package(s) installed: ${browserPackages.join(', ')}; keep browser crawling disabled until Task 12.6`);
} else {
  console.log('Browser runtime packages: none installed (Cheerio-only dependency boundary).');
}

console.log(`Crawlee version: ${expectedVersion}`);
console.log(`Crawlee license: ${expectedLicense}`);
console.log(`Node: ${process.versions.node}`);

for (const warning of warnings) console.warn(`WARN: ${warning}`);
for (const failure of failures) console.error(`FAIL: ${failure}`);

if (failures.length > 0 || (strict && warnings.length > 0)) {
  process.exitCode = 1;
} else {
  console.log(strict ? 'Crawlee compatibility check passed in strict mode.' : 'Crawlee dependency check passed; use --strict for the project Node gate.');
}
