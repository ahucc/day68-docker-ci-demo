const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const yaml = require('js-yaml');

const root = __dirname;
const staticOnly = process.argv.includes('--static-only');
const keepContainers = process.argv.includes('--keep');
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

function readYaml(relativePath) {
  const fullPath = path.join(root, relativePath);
  return yaml.load(fs.readFileSync(fullPath, 'utf8'), { schema: yaml.JSON_SCHEMA });
}

function quoteList(value) {
  return Array.isArray(value) ? value.join(',') : String(value);
}

function run(command, args, label) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true
  });
  if (result.error) {
    failures.push(`${label}: ${result.error.message}`);
    return '';
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().split('\n').slice(-5).join(' | ');
    failures.push(`${label}: exit ${result.status} ${detail}`);
  }
  return (result.stdout || '').trim();
}

function validateStatic() {
  const compose = readYaml('compose.yaml');
  const workflow = readYaml('.github/workflows/ci.yml');
  const services = compose.services || {};
  const db = services.db || {};
  const api = services.api || {};
  const ports = (api.ports || []).map(String);
  const volumes = (db.volumes || []).map(String);
  const steps = workflow.jobs && workflow.jobs.test ? workflow.jobs.test.steps || [] : [];
  const setupNode = steps.find((step) => step.uses && step.uses.startsWith('actions/setup-node@'));

  check(Boolean(services.db && services.api), 'compose: missing db or api service');
  check(db.image === 'postgres:16-alpine', 'compose: db image mismatch');
  check(ports.includes('3000:3000'), 'compose: api port 3000:3000 missing');
  check(api.depends_on && api.depends_on.db && api.depends_on.db.condition === 'service_healthy', 'compose: db health condition missing');
  check(volumes.some((item) => item.startsWith('dbdata:')), 'compose: named db volume missing');
  check(Boolean(workflow.on && workflow.on.push && workflow.on.push.branches), 'ci: push branches missing');
  check(Boolean(workflow.on && Object.prototype.hasOwnProperty.call(workflow.on, 'workflow_dispatch')), 'ci: workflow_dispatch missing');
  check(steps.length >= 5, 'ci: steps fewer than 5');
  check(Boolean(setupNode && setupNode.with && setupNode.with['node-version'] === '22'), 'ci: node-version 22 missing');

  console.log(`compose services= ${Object.keys(services).join(',')}`);
  console.log(`compose image= ${db.image}`);
  console.log(`compose port= ${quoteList(ports)}`);
  console.log(`compose deps= ${api.depends_on && api.depends_on.db ? api.depends_on.db.condition : 'none'}`);
  console.log(`compose volume= ${quoteList(volumes)}`);
  console.log(`ci name= ${workflow.name}`);
  console.log(`ci branch= ${quoteList(workflow.on.push.branches)}`);
  console.log(`ci steps= ${steps.length} node= ${setupNode && setupNode.with ? setupNode.with['node-version'] : 'none'}`);
}

async function waitForHealth(url, attempts = 30) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const response = await fetch(url);
      const body = await response.text();
      if (response.ok) return body;
    } catch (error) {
      if (i === attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('health endpoint did not become ready');
}

async function validateDocker() {
  const dockerAvailable = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { encoding: 'utf8' });
  if (dockerAvailable.status !== 0) {
    failures.push('docker: daemon unavailable; use --static-only for structure check');
    return;
  }

  run('docker', ['compose', 'config', '--quiet'], 'compose config');
  run('docker', ['compose', 'build', 'api'], 'image build');
  run('docker', ['compose', 'up', '-d', '--wait'], 'compose up');

  try {
    const health = await waitForHealth('http://127.0.0.1:3000/health');
    console.log(`docker health= ${health}`);
    const ps = run('docker', ['compose', 'ps'], 'compose ps');
    console.log(`docker ps:\n${ps.split('\n').slice(0, 4).join('\n')}`);
    const logs = run('docker', ['compose', 'logs', '--no-color', 'api'], 'compose logs');
    console.log(`docker logs:\n${logs.split('\n').slice(-8).join('\n')}`);
  } finally {
    if (!keepContainers) {
      run('docker', ['compose', 'down', '-v'], 'compose down');
    }
  }
}

(async () => {
  validateStatic();
  if (!staticOnly) await validateDocker();
  console.log(`mode= ${staticOnly ? 'static' : 'docker'}`);
  if (failures.length) {
    failures.forEach((item) => console.error(`FAIL ${item}`));
    process.exitCode = 1;
  } else {
    console.log('RESULT ok');
  }
})();
