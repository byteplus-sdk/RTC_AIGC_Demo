const assert = require('node:assert/strict');
const test = require('node:test');
const { checkProject, deploy } = require('./pages.cjs');

const project = { projectId: 'test', appType: 'pages' };
const names = ['RTC_APP_ID', 'RTC_APP_KEY', 'BYTEPLUS_ACCESS_KEY_ID', 'BYTEPLUS_SECRET_ACCESS_KEY', 'DEMO_ACCESS_PASSWORD'];

test('Pages accepts a linked project and checks variable names', () => {
  checkProject(project, names);
  checkProject({ projectId: 'test' }, { data: names.map(name => ({ name })) });
});

test('Pages rejects missing runtime variables and incompatible targets', () => {
  for (const key of names) {
    assert.throws(() => checkProject(project, names.filter(name => name !== key)), new RegExp(key));
  }
  assert.throws(() => checkProject({}, names), /link/i);
  assert.throws(() => checkProject({ ...project, appType: 'agent' }, names), /link/i);
});

test('Pages uploads the checked bundle to the original project', () => {
  const calls = [];
  const run = args => {
    calls.push(args.join(' '));
    return JSON.stringify(names);
  };
  deploy(() => project, run, () => calls.push('build and verify'));
  assert.deepEqual(calls, ['env list --format=json', 'build and verify', 'deploy --prebuilt']);
});

test('Pages stops before upload on a failed build or changed project', () => {
  let current = project;
  const run = args => {
    assert.equal(args[0], 'env');
    return JSON.stringify(names);
  };
  assert.throws(() => deploy(() => current, run, () => { throw new Error('smoke failed'); }), /smoke failed/);
  assert.throws(() => deploy(() => current, run, () => { current = { projectId: 'other' }; }), /target changed/);
});
