import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const PROJECT_DIR =
  process.env.PROJECT_DIR || '/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite';
const TARGET_SCRIPT_PATH =
  process.env.TARGET_SCRIPT_PATH || path.join(PROJECT_DIR, 'run-exhaustive-audit.mjs');
const CUSTODY_LOG_PATH =
  process.env.CUSTODY_LOG_PATH ||
  path.join(PROJECT_DIR, 'lighthouse-reports', 'chain-of-custody.log');

const AUDIT_SCRIPT_CONTENT = `import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const PROJECT_DIR = process.env.PROJECT_DIR || ${JSON.stringify(PROJECT_DIR)};
const TARGET_URL = process.env.AUDIT_URL || 'http://localhost:3000/';
const OUT_DIR = process.env.OUT_DIR || path.join(PROJECT_DIR, 'lighthouse-reports');
const WATCH_ASSETS = (process.env.WATCH_ASSETS || '/ScrollWrite-Full-User-Guide.pdf')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MANAGE_SERVER = process.env.MANAGE_SERVER !== 'false';

const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function fmtMs(val) {
  return typeof val === 'number' ? \`\${Math.round(val)} ms\` : 'N/A';
}

function fmtSec(val) {
  return typeof val === 'number' ? \`\${(val / 1000).toFixed(1)} s\` : 'N/A';
}

function score100(cat) {
  return typeof cat?.score === 'number' ? Math.round(cat.score * 100) : 'N/A';
}

class CustodyLedger {
  constructor(filePath) {
    this.filePath = filePath;
    this.entries = [];
  }

  record(step, status, details = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      step,
      status,
      pid: process.pid,
      ...details,
    };
    this.entries.push(entry);
    console.log(\`[CUSTODY \${entry.timestamp}] [\${status}] \${step}\`, details);
  }

  async flush() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const lines = this.entries.map((e) => JSON.stringify(e)).join('\\n') + '\\n';
    await fs.appendFile(this.filePath, lines, 'utf8');
  }
}

function runCommand(cmd, args, cwd, custody, stepName) {
  return new Promise((resolve, reject) => {
    custody.record(stepName, 'START', { cmd, args, cwd });
    const child = spawn(cmd, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('error', (err) => {
      custody.record(stepName, 'ERROR', { error: err.message });
      reject(err);
    });

    child.on('close', (code) => {
      if (code === 0) {
        custody.record(stepName, 'SUCCESS', {
          exitCode: code,
          stdoutBytes: Buffer.byteLength(stdout),
          stderrBytes: Buffer.byteLength(stderr),
        });
        resolve({ stdout, stderr });
      } else {
        custody.record(stepName, 'FAILED', {
          exitCode: code,
          stderrTail: stderr.slice(-500),
        });
        reject(new Error(\`\${stepName} exited with code \${code}\`));
      }
    });
  });
}

async function waitForUrl(url, custody, timeoutMs = 30000) {
  const stepName = 'WAIT_FOR_SERVER';
  custody.record(stepName, 'START', { url, timeoutMs });
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) {
        custody.record(stepName, 'SUCCESS', {
          url,
          status: res.status,
          elapsedMs: Date.now() - start,
        });
        return;
      }
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  custody.record(stepName, 'TIMEOUT', { url, timeoutMs });
  throw new Error(\`Timed out waiting for \${url}\`);
}

function startServer(cwd, custody) {
  const stepName = 'START_PRODUCTION_SERVER';
  custody.record(stepName, 'START', { cmd: 'npm', args: ['run', 'start'], cwd });
  const child = spawn('npm', ['run', 'start'], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });

  child.stdout.on('data', (d) => {
    const text = d.toString().trim();
    if (text) process.stdout.write(\`[next-start] \${text}\\n\`);
  });
  child.stderr.on('data', (d) => {
    const text = d.toString().trim();
    if (text) process.stderr.write(\`[next-start:err] \${text}\\n\`);
  });

  custody.record(stepName, 'SPAWNED', { childPid: child.pid });
  return child;
}

async function stopServer(child, custody) {
  if (!child || child.killed) return;
  const stepName = 'STOP_PRODUCTION_SERVER';
  custody.record(stepName, 'START', { childPid: child.pid });
  try {
    if (process.platform !== 'win32' && child.pid) {
      process.kill(-child.pid, 'SIGTERM');
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // Ignore if already exited
  }
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        if (process.platform !== 'win32' && child.pid) {
          process.kill(-child.pid, 'SIGKILL');
        } else {
          child.kill('SIGKILL');
        }
      } catch {
        // Ignore
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  custody.record(stepName, 'SUCCESS', { childPid: child.pid });
}

async function runSinglePass(chromePort, formFactor, timestamp, custody, outDir) {
  const stepName = \`LIGHTHOUSE_\${formFactor.toUpperCase()}\`;
  custody.record(stepName, 'START', { formFactor, url: TARGET_URL });

  const isDesktop = formFactor === 'desktop';
  const flags = {
    port: chromePort,
    output: ['json', 'html'],
    onlyCategories: CATEGORIES,
    formFactor,
    screenEmulation: isDesktop
      ? { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false }
      : { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
    throttlingMethod: isDesktop ? 'provided' : 'simulate',
  };

  const runnerResult = await lighthouse(TARGET_URL, flags);
  const [jsonStr, htmlStr] = Array.isArray(runnerResult.report)
    ? runnerResult.report
    : [runnerResult.report, ''];

  const baseName = \`scrollwrite-\${formFactor}-\${timestamp}\`;
  const jsonPath = path.join(outDir, \`\${baseName}.report.json\`);
  const htmlPath = path.join(outDir, \`\${baseName}.report.html\`);

  await fs.writeFile(jsonPath, jsonStr, 'utf8');
  if (htmlStr) {
    await fs.writeFile(htmlPath, htmlStr, 'utf8');
  }

  custody.record(stepName, 'SUCCESS', {
    formFactor,
    jsonPath,
    jsonSha256: sha256(jsonStr),
    jsonBytes: Buffer.byteLength(jsonStr),
    htmlPath: htmlStr ? htmlPath : null,
    htmlSha256: htmlStr ? sha256(htmlStr) : null,
    htmlBytes: htmlStr ? Buffer.byteLength(htmlStr) : 0,
  });

  return { lhr: runnerResult.lhr, jsonPath, htmlPath };
}

function extractDeepDetails(lhr) {
  const audits = lhr.audits || {};

  const metrics = {
    fcp: audits['first-contentful-paint']?.numericValue,
    lcp: audits['largest-contentful-paint']?.numericValue,
    tbt: audits['total-blocking-time']?.numericValue,
    cls: audits['cumulative-layout-shift']?.numericValue,
    speedIndex: audits['speed-index']?.numericValue,
    tti: audits['interactive']?.numericValue,
    maxFid: audits['max-potential-fid']?.numericValue,
    ttfb: audits['server-response-time']?.numericValue,
  };

  const bootupItems = (audits['bootup-time']?.details?.items || [])
    .slice()
    .sort((a, b) => (b.total || 0) - (a.total || 0))
    .slice(0, 10);

  const mainThreadItems = audits['mainthread-work-breakdown']?.details?.items || [];
  const mainThreadTotal = audits['mainthread-work-breakdown']?.numericValue;

  const longTasks = (audits['long-tasks']?.details?.items || [])
    .slice()
    .sort((a, b) => (b.duration || 0) - (a.duration || 0))
    .slice(0, 10);

  const networkItems = audits['network-requests']?.details?.items || [];
  const watchedMatches = networkItems.filter((item) =>
    WATCH_ASSETS.some((pattern) => (item.url || '').includes(pattern))
  );
  const largestAssets = networkItems
    .slice()
    .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
    .slice(0, 8);

  const failedAudits = [];
  const lowScoring = [];
  const informative = [];
  const manual = [];

  for (const [id, audit] of Object.entries(audits)) {
    if (audit.scoreDisplayMode === 'manual') {
      manual.push({ id, title: audit.title, description: audit.description });
      continue;
    }
    if (audit.scoreDisplayMode === 'informative') {
      informative.push({ id, title: audit.title, displayValue: audit.displayValue || '' });
      continue;
    }
    if (typeof audit.score === 'number') {
      if (audit.score === 0 && audit.scoreDisplayMode === 'binary') {
        failedAudits.push({
          id,
          title: audit.title,
          displayValue: audit.displayValue || '',
          description: audit.description,
          items: audit.details?.items || [],
        });
      } else if (audit.score < 0.9) {
        lowScoring.push({
          id,
          title: audit.title,
          score: Math.round(audit.score * 100),
          displayValue: audit.displayValue || '',
          description: audit.description,
        });
      }
    }
  }

  return {
    metrics,
    bootupItems,
    mainThreadItems,
    mainThreadTotal,
    longTasks,
    watchedMatches,
    largestAssets,
    failedAudits,
    lowScoring,
    informative,
    manual,
  };
}

function renderSectionForPass(label, pass) {
  const { lhr, jsonPath, htmlPath } = pass;
  const d = extractDeepDetails(lhr);
  const out = [
    \`## \${label.toUpperCase()} Detailed Findings\`,
    \`\`,
    \`- **JSON Artifact:** \\\`\${jsonPath}\\\`\`,
    \`- **HTML Report:** \\\`\${htmlPath}\\\`\`,
    \`\`,
    \`### Failed / Needs Attention Audits (\${d.failedAudits.length})\`,
    \`\`,
  ];

  if (d.failedAudits.length === 0) {
    out.push(\`- None.\`);
  } else {
    for (const f of d.failedAudits) {
      out.push(\`- **\${f.title}** (\\\`\${f.id}\\\`): \${f.description}\`);
      if (f.displayValue) out.push(\`  - *Value:* \${f.displayValue}\`);
      for (const item of f.items.slice(0, 4)) {
        out.push(\`  - *Item:* \\\`\${JSON.stringify(item).slice(0, 160)}\\\`\`);
      }
    }
  }

  out.push(\`\`, \`### Opportunities & Diagnostics Below 90 (\${d.lowScoring.length})\`, \`\`);
  if (d.lowScoring.length === 0) {
    out.push(\`- None.\`);
  } else {
    for (const item of d.lowScoring) {
      const valStr = item.displayValue ? \`, \${item.displayValue}\` : '';
      out.push(\`- **\${item.title}** (\\\`\${item.id}\\\` — score \${item.score}/100\${valStr}): \${item.description}\`);
    }
  }

  out.push(
    \`\`,
    \`### Top Scripts by CPU / Scripting Time\`,
    \`\`,
    \`| Script URL | Total CPU | Scripting | Parse/Compile |\`,
    \`| :--- | :--- | :--- | :--- |\`,
    ...d.bootupItems.map(
      (b) =>
        \`| \\\`\${b.url}\\\` | \${fmtMs(b.total)} | \${fmtMs(b.scripting)} | \${fmtMs(b.scriptParseCompile)} |\`
    ),
    \`\`,
    \`### Main-Thread Work Breakdown (Total: \${fmtMs(d.mainThreadTotal)})\`,
    \`\`,
    \`| Category | Duration |\`,
    \`| :--- | :--- |\`,
    ...d.mainThreadItems.map((m) => \`| \${m.groupLabel || m.group} | \${fmtMs(m.duration)} |\`),
    \`\`,
    \`### Longest Tasks\`,
    \`\`,
    \`| Source / Frame | Start Time | Duration |\`,
    \`| :--- | :--- | :--- |\`,
    ...d.longTasks.map(
      (t) => \`| \\\`\${t.url || 'main-thread'}\\\` | \${fmtMs(t.startTime)} | \${fmtMs(t.duration)} |\`
    ),
    \`\`,
    \`### Watched Asset Check (\\\`\${WATCH_ASSETS.join(', ')}\\\`)\`,
    \`\`,
  );

  if (d.watchedMatches.length === 0) {
    out.push(\`- No matching requests found during initial load.\`);
  } else {
    for (const req of d.watchedMatches) {
      out.push(
        \`- **\\\`\${req.url}\\\`** — start: \${fmtMs(req.startTime)}, priority: \\\`\${req.priority || 'unknown'}\\\`, transfer: \${Math.round((req.transferSize || 0) / 1024)} KB, status: \${req.statusCode}\`
      );
    }
  }

  out.push(
    \`\`,
    \`### Largest Network Transfers\`,
    \`\`,
    \`| URL | Type | Transfer Size | Start Time |\`,
    \`| :--- | :--- | :--- | :--- |\`,
    ...d.largestAssets.map(
      (a) =>
        \`| \\\`\${a.url}\\\` | \${a.resourceType || 'other'} | \${Math.round((a.transferSize || 0) / 1024)} KB | \${fmtMs(a.startTime)} |\`
    ),
    \`\`,
    \`### Informative Diagnostics (\${d.informative.length})\`,
    \`\`,
    ...d.informative.map((inf) =>
      inf.displayValue
        ? \`- **\${inf.title}** (\\\`\${inf.id}\\\`): **\${inf.displayValue}**\`
        : \`- **\${inf.title}** (\\\`\${inf.id}\\\`)\`
    ),
    \`\`,
    \`### Manual Verification Checks (\${d.manual.length})\`,
    \`\`,
    ...d.manual.map((man) => \`- **\${man.title}** (\\\`\${man.id}\\\`): \${man.description}\`),
    \`\`
  );

  return out;
}

async function main() {
  const custodyPath = path.join(OUT_DIR, 'chain-of-custody.log');
  const custody = new CustodyLedger(custodyPath);
  const now = new Date();
  const timestamp = now.toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(OUT_DIR, 'FULL-LIGHTHOUSE-REPORT.md');

  custody.record('AUDIT_SESSION_INIT', 'START', {
    projectDir: PROJECT_DIR,
    targetUrl: TARGET_URL,
    outDir: OUT_DIR,
    manageServer: MANAGE_SERVER,
    nodeVersion: process.version,
  });

  await fs.mkdir(OUT_DIR, { recursive: true });
  custody.record('ENSURE_OUTPUT_DIR', 'SUCCESS', { outDir: OUT_DIR });

  let serverProc = null;
  let chrome = null;

  try {
    if (MANAGE_SERVER) {
      await runCommand('npm', ['run', 'build'], PROJECT_DIR, custody, 'NEXT_BUILD');
      serverProc = startServer(PROJECT_DIR, custody);
      await waitForUrl(TARGET_URL, custody);
    }

    custody.record('LAUNCH_CHROME', 'START', {
      flags: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'],
    });
    chrome = await chromeLauncher.launch({
      chromeFlags: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'],
    });
    custody.record('LAUNCH_CHROME', 'SUCCESS', { port: chrome.port, pid: chrome.pid });

    const mobile = await runSinglePass(chrome.port, 'mobile', timestamp, custody, OUT_DIR);
    const desktop = await runSinglePass(chrome.port, 'desktop', timestamp, custody, OUT_DIR);

    const mMetrics = extractDeepDetails(mobile.lhr).metrics;
    const dMetrics = extractDeepDetails(desktop.lhr).metrics;

    const lines = [
      \`# ScrollWrite Exhaustive Lighthouse Audit Report\`,
      \`\`,
      \`- **Target URL:** \\\`\${TARGET_URL}\\\`\`,
      \`- **Generated At:** \${now.toISOString()}\`,
      \`- **Lighthouse Version:** \${mobile.lhr.lighthouseVersion}\`,
      \`\`,
      \`## 1. Category Scores Summary\`,
      \`\`,
      \`| Category | Mobile | Desktop | Mobile HTML | Desktop HTML |\`,
      \`| --- | --- | --- | --- | --- |\`,
      \`| **Performance** | **\${score100(mobile.lhr.categories?.performance)}/100** | **\${score100(desktop.lhr.categories?.performance)}/100** | \\\`\${mobile.htmlPath}\\\` | \\\`\${desktop.htmlPath}\\\` |\`,
      \`| **Accessibility** | **\${score100(mobile.lhr.categories?.accessibility)}/100** | **\${score100(desktop.lhr.categories?.accessibility)}/100** | \\\`\${mobile.htmlPath}\\\` | \\\`\${desktop.htmlPath}\\\` |\`,
      \`| **Best Practices** | **\${score100(mobile.lhr.categories?.['best-practices'])}/100** | **\${score100(desktop.lhr.categories?.['best-practices'])}/100** | \\\`\${mobile.htmlPath}\\\` | \\\`\${desktop.htmlPath}\\\` |\`,
      \`| **SEO** | **\${score100(mobile.lhr.categories?.seo)}/100** | **\${score100(desktop.lhr.categories?.seo)}/100** | \\\`\${mobile.htmlPath}\\\` | \\\`\${desktop.htmlPath}\\\` |\`,
      \`\`,
      \`## 2. Key Performance Metrics & Lab Timings\`,
      \`\`,
      \`| Metric | Mobile | Desktop |\`,
      \`| --- | --- | --- |\`,
      \`| First Contentful Paint | \${fmtSec(mMetrics.fcp)} | \${fmtSec(dMetrics.fcp)} |\`,
      \`| Largest Contentful Paint | \${fmtSec(mMetrics.lcp)} | \${fmtSec(dMetrics.lcp)} |\`,
      \`| Total Blocking Time | \${fmtMs(mMetrics.tbt)} | \${fmtMs(dMetrics.tbt)} |\`,
      \`| Cumulative Layout Shift | \${mMetrics.cls ?? 'N/A'} | \${dMetrics.cls ?? 'N/A'} |\`,
      \`| Speed Index | \${fmtSec(mMetrics.speedIndex)} | \${fmtSec(dMetrics.speedIndex)} |\`,
      \`| Time to Interactive | \${fmtSec(mMetrics.tti)} | \${fmtSec(dMetrics.tti)} |\`,
      \`\`,
      ...renderSectionForPass('mobile', mobile),
      ...renderSectionForPass('desktop', desktop),
      \`## Chain of Custody (Script Actions)\`,
      \`\`,
      ...custody.entries.map(
        (e) => \`- \\\`\${e.timestamp}\\\` | **\${e.step}** | \\\`\${e.status}\\\` | \\\`\${JSON.stringify(e)}\\\`\`
      ),
      \`\`,
    ];

    const reportMd = lines.join('\\n');
    await fs.writeFile(reportPath, reportMd, 'utf8');
    custody.record('WRITE_MARKDOWN_REPORT', 'SUCCESS', {
      reportPath,
      sha256: sha256(reportMd),
      bytes: Buffer.byteLength(reportMd),
    });

    console.log(\`\\nFULL_LIGHTHOUSE_AUDIT_COMPLETE\\nReport saved to: \${reportPath}\`);
  } catch (err) {
    custody.record('AUDIT_SESSION', 'ERROR', { error: err.message });
    await custody.flush();
    throw err;
  } finally {
    if (chrome) {
      await chrome.kill();
      custody.record('KILL_CHROME', 'SUCCESS', { pid: chrome.pid });
    }
    if (serverProc) {
      await stopServer(serverProc, custody);
    }
    await custody.flush();
  }
}

main().catch((err) => {
  console.error('Audit failed:', err);
  process.exit(1);
});
`;

async function main() {
  const entries = [];
  const log = (step, status, details = {}) => {
    const entry = {
      timestamp: new Date().toISOString(),
      step,
      status,
      pid: process.pid,
      ...details,
    };
    entries.push(entry);
    console.log(`[CUSTODY ${entry.timestamp}] [${status}] ${step}`, details);
  };

  log('CREATE_AUDIT_SCRIPT', 'START', {
    targetScriptPath: TARGET_SCRIPT_PATH,
    custodyLogPath: CUSTODY_LOG_PATH,
  });

  await fs.mkdir(path.dirname(TARGET_SCRIPT_PATH), { recursive: true });
  await fs.writeFile(TARGET_SCRIPT_PATH, AUDIT_SCRIPT_CONTENT, 'utf8');

  const bytes = Buffer.byteLength(AUDIT_SCRIPT_CONTENT, 'utf8');
  const digest = crypto.createHash('sha256').update(AUDIT_SCRIPT_CONTENT, 'utf8').digest('hex');

  log('CREATE_AUDIT_SCRIPT', 'SUCCESS', {
    targetScriptPath: TARGET_SCRIPT_PATH,
    bytes,
    sha256: digest,
  });

  await fs.mkdir(path.dirname(CUSTODY_LOG_PATH), { recursive: true });
  await fs.appendFile(
    CUSTODY_LOG_PATH,
    entries.map((e) => JSON.stringify(e)).join('\n') + '\n',
    'utf8'
  );
}

main().catch((err) => {
  console.error('Failed to create audit script:', err);
  process.exit(1);
});