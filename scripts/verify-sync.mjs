import { execFileSync } from 'node:child_process';

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function errorMessage(error) {
  if (error && typeof error === 'object') {
    const stderr = 'stderr' in error ? String(error.stderr ?? '').trim() : '';
    if (stderr) return stderr;
    if ('message' in error) return String(error.message);
  }
  return String(error);
}

let failures = 0;

function pass(label) {
  console.log(`[PASS] ${label}`);
}

function fail(label, detail) {
  failures += 1;
  console.error(`[FAIL] ${label}${detail ? `: ${detail}` : ''}`);
}

// 1. Working tree must be clean (no uncommitted or untracked files).
try {
  const status = git(['status', '--short']);
  if (status === '') {
    pass('Working tree is clean');
  } else {
    fail(
      'Working tree has uncommitted or untracked files',
      status.replace(/\r?\n/g, ' | '),
    );
  }
} catch (error) {
  fail('Could not inspect working tree with git status', errorMessage(error));
}

// 2. Ignored artifacts must never be tracked.
try {
  const files = git(['ls-files'])
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
  const forbidden = files.filter(
    (file) =>
      /^dist\//.test(file) ||
      /^node_modules\//.test(file) ||
      /(^|\/)\.env/.test(file),
  );
  if (forbidden.length === 0) {
    pass('No ignored artifacts are tracked (dist/, node_modules/, .env*)');
  } else {
    fail('Ignored artifacts are tracked in Git', forbidden.join(', '));
  }
} catch (error) {
  fail('Could not list tracked files with git ls-files', errorMessage(error));
}

// 3. origin must point to github.com.
try {
  const url = git(['remote', 'get-url', 'origin']);
  if (/github\.com/i.test(url)) {
    pass(`origin points to github.com (${url})`);
  } else {
    fail('origin does not point to github.com', url);
  }
} catch (error) {
  fail('Could not read the origin remote URL', errorMessage(error));
}

// 4. Local HEAD must match the remote origin/main branch exactly.
try {
  const head = git(['rev-parse', 'HEAD']);
  const remoteLine = git(['ls-remote', 'origin', 'refs/heads/main']);
  const remoteSha = remoteLine.split(/\s+/)[0] ?? '';
  if (remoteSha !== '' && head === remoteSha) {
    pass(`HEAD matches origin/main (${head})`);
  } else {
    fail(
      'HEAD does not match origin/main',
      `HEAD=${head} origin/main=${remoteSha || '(missing)'}`,
    );
  }
} catch (error) {
  fail('Could not compare HEAD with origin/main', errorMessage(error));
}

if (failures > 0) {
  console.error(
    `verify:sync failed with ${failures} issue(s). Commit and push to origin/main before closing the task.`,
  );
  process.exitCode = 1;
} else {
  console.log(
    'verify:sync passed: working tree is clean and HEAD matches origin/main.',
  );
}
