const { execFileSync } = require('node:child_process');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const web = path.resolve(__dirname, '../web');

function iga(args, capture = false) {
  const cli = require.resolve('@byteplus-iga-pages/cli/bin/bp-iga.js', { paths: [web] });
  return execFileSync(process.execPath, [cli, 'pages', ...args], {
    cwd: web, stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8',
    env: { ...process.env, DEMO_PAGES_BUILD: '1' },
  });
}

function checkProject(project, names) {
  if (!project.projectId || (project.appType && project.appType !== 'pages')) {
    throw new Error('Link a Pages upload project in web/ with bp-iga pages link.');
  }
  const required = ['RTC_APP_ID', 'RTC_APP_KEY', 'BYTEPLUS_ACCESS_KEY_ID', 'BYTEPLUS_SECRET_ACCESS_KEY', 'DEMO_ACCESS_PASSWORD'];
  const keys = new Set();
  function collect(value) {
    if (typeof value === 'string') keys.add(value);
    else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        keys.add(key);
        collect(item);
      }
    }
  }
  collect(names);
  const missing = required.filter(name => !keys.has(name));
  if (missing.length) throw new Error('Missing IGA Pages variables: ' + missing.join(', '));
}

function linkedProject() {
  const file = path.join(web, '.iga/project.json');
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch { throw new Error('In web/, link the target with npm run iga -- pages link --project <name>.'); }
}

function build() {
  iga(['build']);
  execFileSync(process.execPath, [path.join(__dirname, 'pages-smoke.mjs')], { stdio: 'inherit' });
}

function deploy(readTarget = linkedProject, run = iga, buildAndCheck = build) {
  const project = readTarget();
  checkProject(project, JSON.parse(run(['env', 'list', '--format=json'], true)));
  console.log('IGA Pages project:', project.projectId);
  buildAndCheck();
  if (readTarget().projectId !== project.projectId) throw new Error('IGA Pages target changed during build.');
  run(['deploy', '--prebuilt']);
}

function main(action) {
  if (readdirSync(web).some(name => /^\.env($|\.)/.test(name))) {
    throw new Error('Keep local environment files in the Demo root, outside web/.');
  }
  if (action === 'build') return build();
  if (action === 'deploy') return deploy();
  throw new Error('Expected build or deploy.');
}

if (require.main === module) {
  try { main(process.argv[2]); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { checkProject, deploy };
