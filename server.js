import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const PT_HEAD_SNIPPET = [
  '<link rel="stylesheet" href="/page-transitions.css">',
  '<script>if(!window.matchMedia||!window.matchMedia("(prefers-reduced-motion:reduce)").matches){document.documentElement.classList.add("pt-enter-init");}</script>'
].join('\n');

const PT_BODY_SNIPPET = '<script src="/page-transitions.js" defer></script>';

// Cache léger par mtime pour injecter le système global de transitions dans chaque page HTML
const htmlRouteMap = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/parcours', 'parcours.html'],
  ['/parcours.html', 'parcours.html'],
  ['/voyages', 'voyages.html'],
  ['/voyages.html', 'voyages.html'],
  ['/videos', 'videos.html'],
  ['/videos.html', 'videos.html']
]);

function sendHtmlWithTransitions(res, filePath) {
  fs.readFile(filePath, 'utf8', (err, html) => {
    if (err) {
      res.status(404).send('Not found');
      return;
    }

    let output = html;

    if (!output.includes('/page-transitions.css')) {
      if (/<\/head>/i.test(output)) {
        output = output.replace(/<\/head>/i, `${PT_HEAD_SNIPPET}\n</head>`);
      } else {
        output = `${PT_HEAD_SNIPPET}\n${output}`;
      }
    }

    if (!output.includes('/page-transitions.js')) {
      if (/<\/body>/i.test(output)) {
        output = output.replace(/<\/body>/i, `${PT_BODY_SNIPPET}\n</body>`);
      } else {
        output = `${output}\n${PT_BODY_SNIPPET}`;
      }
    }

    res.type('html').send(output);
  });
}

// Middleware global : applique automatiquement les transitions à toutes les pages HTML existantes et futures
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();

  const mappedFile = htmlRouteMap.get(req.path);
  if (mappedFile) {
    return sendHtmlWithTransitions(res, path.join(__dirname, mappedFile));
  }

  if (req.path.endsWith('.html')) {
    const safeRel = path.normalize(req.path).replace(/^(\.\.(\/|\\|$))+/, '');
    const candidate = path.join(__dirname, safeRel);
    if (
      candidate.startsWith(__dirname + path.sep) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      return sendHtmlWithTransitions(res, candidate);
    }
  }

  return next();
});

app.use(express.static(__dirname));

app.get('*', (req, res) => {
  sendHtmlWithTransitions(res, path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running at http://0.0.0.0:${PORT}`);
});
