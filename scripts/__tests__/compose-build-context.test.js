const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
const serviceContexts = {
  identity: 'services/identity',
  'event-catalog': 'services/event-catalog',
  inventory: 'services/inventory',
  'catalog-worker': 'services/event-catalog',
};

function serviceBlock(name) {
  const match = new RegExp(`^[ ]{2}${name}:\\s*$`, 'm').exec(compose);
  assert.ok(match, `Compose must define the ${name} service`);
  const start = match.index + match[0].length;
  const rest = compose.slice(start);
  const nextService = /^[ ]{2}[\w-]+:\s*$/m.exec(rest);
  return nextService ? rest.slice(0, nextService.index) : rest;
}

describe('service image build contexts', () => {
  for (const [service, expectedContext] of Object.entries(serviceContexts)) {
    it(`${service} builds from its owning service directory`, () => {
      const block = serviceBlock(service);
      const contextMatch = /^\s+context:\s*(.+)$/m.exec(block);
      const dockerfileMatch = /^\s+dockerfile:\s*(.+)$/m.exec(block);
      assert.ok(contextMatch, `${service} must declare a build context`);
      assert.ok(dockerfileMatch, `${service} must declare a Dockerfile`);
      const contextPath = path.resolve(root, contextMatch[1].trim());
      assert.equal(path.relative(root, contextPath).split(path.sep).join('/'), expectedContext);
      assert.ok(fs.existsSync(path.join(contextPath, dockerfileMatch[1].trim())));
      for (const directory of ['src', 'scripts', 'migrations']) {
        assert.ok(
          fs.existsSync(path.join(contextPath, directory)),
          `${service} build context must contain ${directory}/ copied by its Dockerfile`,
        );
      }
    });
  }
});

describe('Booking worker shared contract image', () => {
  for (const service of ['booking', 'worker']) {
    it(`${service} image preserves the monorepo path for shared event contracts`, () => {
      const block = serviceBlock(service);
      assert.match(block, /^\s+context:\s*\.\s*$/m);
      assert.match(block, /^\s+dockerfile:\s*services\/booking\/Dockerfile\s*$/m);
    });
  }

  it('copies the shared event contracts at the path expected by the Booking service', () => {
    const dockerfile = fs.readFileSync(path.join(root, 'services/booking/Dockerfile'), 'utf8');
    assert.match(dockerfile, /WORKDIR \/app\/services\/booking/);
    assert.match(dockerfile, /COPY --chown=node:node packages\/event-contracts \/app\/packages\/event-contracts/);
    assert.equal(
      path.resolve('/app/services/booking/src/modules/messaging', '../../../../../packages/event-contracts/topics'),
      path.resolve('/app/packages/event-contracts/topics'),
    );
  });
});

const workflow = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');

describe('CI Kafka topic bootstrap', () => {
  it('provides the host broker address when creating topics', () => {
    const stepStart = workflow.indexOf('- name: Migrate service test databases and bootstrap topics');
    assert.notEqual(stepStart, -1, 'CI must define the migration and topic bootstrap step');
    const nextStep = workflow.indexOf('\n      - name:', stepStart + 1);
    const block = workflow.slice(stepStart, nextStep === -1 ? undefined : nextStep);
    assert.match(block, /KAFKA_BROKERS:\s*localhost:9092/);
  });
});


