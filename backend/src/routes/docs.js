// backend/src/routes/docs.js
// Self-contained API reference: an OpenAPI 3 document plus a small viewer that
// needs no CDN (works offline on local dev and in restricted networks).
const { buildOpenApi } = require('../utils/openapi');

const VIEWER = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SPMS — API Reference</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 15px/1.5 system-ui, sans-serif; background: #0f172a; color: #e2e8f0; }
  header { padding: 24px 32px; background: #1e293b; border-bottom: 1px solid #334155; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  header p { margin: 0; color: #94a3b8; }
  main { max-width: 1060px; margin: 0 auto; padding: 24px 32px 64px; }
  input { width: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: 8px;
          border: 1px solid #475569; background: #1e293b; color: inherit; font: inherit; }
  h2 { margin: 28px 0 10px; font-size: 15px; text-transform: uppercase; letter-spacing: .08em; color: #94a3b8; }
  .row { display: flex; gap: 12px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid #1e293b; }
  .method { flex: 0 0 64px; font: 700 11px/20px ui-monospace, monospace; text-align: center;
            border-radius: 5px; background: #1d4ed8; color: white; }
  .method.post { background: #15803d; } .method.put, .method.patch { background: #b45309; }
  .method.delete { background: #b91c1c; }
  .path { font: 13px ui-monospace, monospace; }
  .summary { margin-left: auto; color: #94a3b8; font-size: 12px; }
  .public::after { content: ' public'; color: #38bdf8; font-size: 11px; }
  a { color: #93c5fd; }
</style>
</head>
<body>
<header>
  <h1>SPMS — API Reference</h1>
  <p>Generated from mounted routes · <a href="/api-docs.json">OpenAPI JSON</a></p>
</header>
<main>
  <input id="search" type="search" placeholder="Filter endpoints by path or method…" aria-label="Filter endpoints">
  <div id="spec"></div>
</main>
<script>
(function () {
  var root = document.getElementById('spec');
  var filter = document.getElementById('search');
  var operations = [];
  fetch('/api-docs.json').then(function (r) { return r.json(); }).then(function (spec) {
    Object.keys(spec.paths).forEach(function (path) {
      Object.keys(spec.paths[path]).forEach(function (method) {
        var op = spec.paths[path][method];
        operations.push({ path: path, method: method, op: op, tag: op.tags[0] || 'Other' });
      });
    });
    render('');
    filter.addEventListener('input', function () { render(filter.value.trim().toLowerCase()); });
  }).catch(function (err) {
    root.textContent = 'Could not load /api-docs.json: ' + err.message;
  });

  function render(query) {
    root.textContent = '';
    var groups = {};
    operations.filter(function (item) {
      return !query || item.path.toLowerCase().indexOf(query) >= 0 || item.method.indexOf(query) >= 0;
    }).forEach(function (item) {
      (groups[item.tag] = groups[item.tag] || []).push(item);
    });
    Object.keys(groups).sort().forEach(function (tag) {
      var heading = document.createElement('h2');
      heading.textContent = tag + ' (' + groups[tag].length + ')';
      root.appendChild(heading);
      groups[tag].forEach(function (item) {
        var row = document.createElement('div');
        row.className = 'row';
        var badge = document.createElement('span');
        badge.className = 'method ' + item.method;
        badge.textContent = item.method.toUpperCase();
        var path = document.createElement('span');
        path.className = 'path' + (Array.isArray(item.op.security) && item.op.security.length === 0 ? ' public' : '');
        path.textContent = item.path;
        var summary = document.createElement('span');
        summary.className = 'summary';
        summary.textContent = item.op.operationId;
        row.appendChild(badge); row.appendChild(path); row.appendChild(summary);
        root.appendChild(row);
      });
    });
  }
})();
</script>
</body>
</html>`;

function createDocsHandlers(getRoutes) {
  return {
    html(req, res) {
      res.type('html').send(VIEWER);
    },
    json(req, res) {
      res.type('application/json').send(JSON.stringify(buildOpenApi(getRoutes()), null, 2));
    },
  };
}

module.exports = { createDocsHandlers, VIEWER };
