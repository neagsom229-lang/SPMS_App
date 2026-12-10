// backend/src/utils/openapi.js
// Generates an OpenAPI 3 document from the routes the app actually mounts.
// The route inventory is the same one the frontend/backend contract test uses,
// so the reference cannot drift away from the running API.
const toOpenApiPath = (expressPath) =>
  expressPath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');

const tagFor = (expressPath) => {
  const parts = expressPath.split('/').filter(Boolean);
  const segment = parts[1] || parts[0] || 'system';
  const labels = {
    api: 'System',
    health: 'Operations',
    'api-docs': 'Documentation',
  };
  return labels[segment] || segment.charAt(0).toUpperCase() + segment.slice(1);
};

const isPublicPath = (expressPath) =>
  /^\/health(\/|$)/.test(expressPath) ||
  /^\/api-docs(\/|$)/.test(expressPath) ||
  /^\/api\/public(\/|$)/.test(expressPath) ||
  /^\/api\/auth\/(login|google|register-client)$/.test(expressPath);

const operationIdFor = (method, openApiPath) =>
  `${method.toLowerCase()}_${openApiPath
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')}`;

function buildOpenApi(routes, options = {}) {
  const paths = {};
  const usedIds = new Set();

  for (const route of routes) {
    if (!route || !route.method || !route.path) continue;
    const method = route.method.toLowerCase();
    const path = toOpenApiPath(route.path);
    const operationId = operationIdFor(method, path);
    if (usedIds.has(operationId)) continue;
    usedIds.add(operationId);

    if (!paths[path]) paths[path] = {};
    const params = [...path.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((match) => ({
      name: match[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));

    paths[path][method] = {
      tags: [tagFor(route.path)],
      summary: `${route.method} ${path}`,
      operationId,
      ...(params.length ? { parameters: params } : {}),
      ...(isPublicPath(route.path) ? { security: [] } : {}),
      responses: {
        200: { description: 'Successful response' },
        400: { description: 'Invalid request' },
        401: { description: 'Authentication required' },
        403: { description: 'Access denied' },
        404: { description: 'Not found' },
        500: { description: 'Internal server error' },
      },
    };
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'SPMS API Reference',
      version: '1.0.0',
      description: 'Sale & Product Management System API. Generated from the mounted Express routes.',
    },
    servers: [{ url: options.serverUrl || process.env.API_DOCS_SERVER_URL || 'http://localhost:5000' }],
    tags: [...new Set(Object.values(paths).flatMap((ops) => Object.values(ops).flatMap((op) => op.tags)))].sort().map((name) => ({ name })),
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        tenantId: { type: 'apiKey', in: 'header', name: 'x-tenant-id' },
      },
    },
    security: [{ bearerAuth: [] }, { tenantId: [] }],
    paths,
  };
}

module.exports = { buildOpenApi, toOpenApiPath, tagFor, isPublicPath, operationIdFor };
