// Build the private version.
//  - dist/           the public sign-in shell for Firebase Hosting (no reference content)
//  - build/content.json   the content, uploaded to Firestore by publish-content.mjs
// index.html in the repo stays the single source of truth for the content.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { build } from 'esbuild';

const SRC = 'index.html';
const START = '<button type="button" class="resume-chip" id="resumeChip" hidden>Resume</button>';
const END = '</div><!-- /main -->';
const MAX_DOC = 1000000; // Firestore allows about 1 MiB per document

function must(cond, what) { if (!cond) throw new Error('build: ' + what); }
function replaceOnce(s, from, to, what) {
  const n = s.split(from).length - 1;
  must(n === 1, `expected one "${what}", found ${n}`);
  return s.replace(from, to);
}

const page = readFileSync(SRC, 'utf8');
const a = page.indexOf(START);
const b = page.indexOf(END);
must(a > 0 && b > a, 'content markers not found');
const region = page.slice(a + START.length, b);

// One Firestore document per topic.
const marks = [...region.matchAll(/<div class="fw-content[^"]*" id="fw-([a-z]+)"/g)];
must(marks.length > 0, 'no topics found');
const docs = marks.map((m, i) => {
  const from = i === 0 ? 0 : m.index;
  const to = i + 1 < marks.length ? marks[i + 1].index : region.length;
  const html = region.slice(from, to);
  must(Buffer.byteLength(html) < MAX_DOC, `topic ${m[1]} is too large for one document`);
  return { id: String(i + 1).padStart(2, '0') + '-' + m[1], order: i + 1, fw: m[1], html };
});

const gateMarkup = `
<div class="auth-gate" id="authGate">
  <div class="auth-card">
    <div class="fw-kicker">Private reference</div>
    <h1>Procurement Reference Suite</h1>
    <p>Sign in with an allowed Google account to open the reference.</p>
    <button type="button" class="auth-btn" id="authBtn" hidden>Sign in with Google</button>
    <button type="button" class="auth-btn auth-btn-quiet" id="authSignOut" hidden>Sign out</button>
    <p class="auth-msg" id="authMsg" role="status" aria-live="polite">Checking sign-in…</p>
  </div>
</div>
`;

const gateCss = `
body.locked .top-nav, body.locked .index-rail, body.locked .index-backdrop, body.locked .skip-link { display: none !important; }
body.locked .main { margin: 0 !important; padding: 0 !important; max-width: none !important; }
.auth-gate { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
.auth-card { max-width: 420px; width: 100%; text-align: left; }
.auth-card h1 { margin: 8px 0 12px; }
.auth-card p { font-size: 15px; line-height: 1.6; }
.auth-btn { margin-top: 16px; display: block; width: 100%; padding: 12px 16px; font: inherit; font-size: 15px; border-radius: 8px; border: 1px solid var(--gold); background: var(--gold); color: #fff; cursor: pointer; }
.auth-btn-quiet { background: transparent; color: inherit; border-color: currentColor; }
.auth-btn:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
.auth-msg { min-height: 1.6em; margin-top: 12px; }
.index-account { margin-top: 24px; padding-top: 12px; border-top: 1px solid rgba(127,127,127,.25); }
.index-signout { font: inherit; font-size: 14px; padding: 8px 12px; border-radius: 6px; border: 1px solid currentColor; background: transparent; color: inherit; cursor: pointer; }
`;

let shell = page.slice(0, a + START.length) + gateMarkup + page.slice(b);
shell = replaceOnce(shell, '<body>', '<body class="locked">', 'body tag');
shell = replaceOnce(shell, '</style>', gateCss + '</style>', 'style end');
// Start the app only after the content is in the page.
shell = replaceOnce(shell, "  document.addEventListener('DOMContentLoaded', () => {", '  window.__startApp = () => {', 'startup');
shell = replaceOnce(shell, "  });\n  window.addEventListener('hashchange', applyHash);\n</script>",
  "    window.addEventListener('hashchange', applyHash);\n  };\n</script>\n<script type=\"module\" src=\"gate.js\"></script>", 'startup end');
must(!/class="fw-content/.test(shell), 'content left in the shell');

rmSync('dist', { recursive: true, force: true });
rmSync('build', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
mkdirSync('build', { recursive: true });
writeFileSync('dist/index.html', shell);
for (const f of ['sw.js', 'manifest.json', 'favicon.svg', 'favicon.ico']) cpSync(f, 'dist/' + f);
cpSync('icons', 'dist/icons', { recursive: true });
await build({
  entryPoints: ['src/gate.js'], bundle: true, minify: true, format: 'esm',
  target: ['es2020'], outfile: 'dist/gate.js', legalComments: 'none'
});
writeFileSync('build/content.json', JSON.stringify(docs));
console.log(`shell ${shell.length} chars, ${docs.length} topics, largest ${Math.max(...docs.map(d => d.html.length))} chars`);
