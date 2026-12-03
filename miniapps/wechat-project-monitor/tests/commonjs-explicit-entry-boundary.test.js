const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const miniappRoot = path.join(__dirname, '..');
const productionRoots = [
  'app.js',
  'pages',
  'components',
  'services',
  'models',
  'utils',
  'config',
  'mocks'
];
const excludedDirectories = new Set([
  'docs',
  'fixtures',
  'miniprogram_npm',
  'node_modules'
]);

function listProductionJavaScript(root, roots = productionRoots) {
  const files = [];

  function visit(targetPath) {
    if (!fs.existsSync(targetPath)) return;

    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      if (excludedDirectories.has(path.basename(targetPath))) return;
      fs.readdirSync(targetPath, { withFileTypes: true }).forEach((entry) => {
        if (entry.isDirectory() && excludedDirectories.has(entry.name)) return;
        visit(path.join(targetPath, entry.name));
      });
      return;
    }

    if (targetPath.endsWith('.js') && !targetPath.endsWith('.test.js')) {
      files.push(targetPath);
    }
  }

  roots.forEach((entry) => visit(path.join(root, entry)));
  return files.sort();
}

function extractRequireArguments(source) {
  const entries = [];
  const requirePattern = /\brequire\s*\(([^)]*)\)/g;
  let match;

  while ((match = requirePattern.exec(source))) {
    const argument = match[1].trim();
    const literal = argument.match(/^(['"])([^'"]+)\1$/);
    entries.push({
      argument,
      request: literal ? literal[2] : null
    });
  }

  return entries;
}

function auditCommonJsEntries(root, roots = productionRoots) {
  const violations = [];

  listProductionJavaScript(root, roots).forEach((filePath) => {
    const source = fs.readFileSync(filePath, 'utf8');
    const sourceLabel = path.relative(root, filePath).split(path.sep).join('/');

    extractRequireArguments(source).forEach(({ argument, request }) => {
      if (!request) {
        violations.push({
          type: 'dynamic',
          message: `Runtime CommonJS import must be a static string: ${sourceLabel} -> require(${argument})`
        });
        return;
      }

      if (!request.startsWith('.')) return;

      const exactTarget = path.resolve(path.dirname(filePath), request);
      if (fs.existsSync(exactTarget)) {
        if (fs.statSync(exactTarget).isDirectory()) {
          violations.push({
            type: 'directory',
            message: [
              'Runtime CommonJS import must use an explicit file entry:',
              `${sourceLabel} -> require('${request}')`,
              `Suggested: require('${request.replace(/\/$/, '')}/index.js')`
            ].join('\n')
          });
        }
        return;
      }

      if (fs.existsSync(`${exactTarget}.js`) || fs.existsSync(`${exactTarget}.json`)) {
        return;
      }

      violations.push({
        type: 'missing',
        message: `Runtime CommonJS import target does not exist: ${sourceLabel} -> require('${request}')`
      });
    });
  });

  return violations;
}

function withTemporaryProject(files, callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-commonjs-'));

  try {
    Object.entries(files).forEach(([filePath, content]) => {
      const absolutePath = path.join(root, filePath);
      fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
      fs.writeFileSync(absolutePath, content);
    });
    callback(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('directory imports are rejected with an explicit index.js suggestion', () => {
  withTemporaryProject({
    'services/mobileDataService.js': "require('./mobile-read-model');\nrequire('./mobile-page-state');\n",
    'services/mobile-read-model/index.js': 'module.exports = {};\n',
    'services/mobile-page-state/index.js': 'module.exports = {};\n'
  }, (root) => {
    const violations = auditCommonJsEntries(root, ['services']);

    assert.equal(violations.length, 2);
    assert.ok(violations.every((item) => item.type === 'directory'));
    assert.match(violations[0].message, /services\/mobileDataService\.js/);
    assert.match(violations[0].message, /index\.js/);
  });
});

test('explicit files, explicit index.js, extensionless files and JSON are allowed', () => {
  withTemporaryProject({
    'services/index.js': [
      "require('./mobile-read-model/index.js');",
      "require('./helper.js');",
      "require('./extensionless');",
      "require('./settings.json');"
    ].join('\n'),
    'services/mobile-read-model/index.js': 'module.exports = {};\n',
    'services/helper.js': 'module.exports = {};\n',
    'services/extensionless.js': 'module.exports = {};\n',
    'services/settings.json': '{}\n'
  }, (root) => {
    assert.deepEqual(auditCommonJsEntries(root, ['services']), []);
  });
});

test('missing and dynamic runtime imports are rejected without executing modules', () => {
  withTemporaryProject({
    'pages/index.js': "require('./missing');\nrequire('./' + moduleName);\nthrow new Error('must not execute');\n"
  }, (root) => {
    const violations = auditCommonJsEntries(root, ['pages']);

    assert.deepEqual(violations.map((item) => item.type), ['missing', 'dynamic']);
    assert.match(violations[0].message, /target does not exist/);
  });
});

test('test files and fixture directories are outside the production scan', () => {
  withTemporaryProject({
    'pages/index.js': "require('./helper');\n",
    'pages/helper.js': 'module.exports = {};\n',
    'pages/index.test.js': "require('./missing-test-target');\n",
    'pages/fixtures/broken.js': "require('./missing-fixture-target');\n"
  }, (root) => {
    assert.deepEqual(auditCommonJsEntries(root, ['pages']), []);
  });
});

test('miniapp production runtime does not rely on CommonJS directory resolution', () => {
  const violations = auditCommonJsEntries(miniappRoot);

  assert.deepEqual(
    violations,
    [],
    violations.map((item) => item.message).join('\n\n')
  );
});
