// Pages advanced mode: no upstream origin, secrets, or external fetches.
// Build-time constants contain only reviewed public paths and response policy.
const { routes, headers: securityHeaders } = null /* BUILD_POLICY */;
const notFound = '<!doctype html><html lang="en"><meta charset="utf-8"><title>404 Not Found</title><h1>404 Not Found</h1></html>\n';
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = new Headers(securityHeaders);
    const respond = (body, status, type = 'text/html; charset=utf-8') => {
      headers.set('Content-Type', type);
      return new Response(request.method === 'HEAD' ? null : body, { status, headers });
    };
    if (url.pathname === '/healthz') return respond('ok\n', 200, 'text/plain');
    if (url.pathname === '/calculator') {
      headers.set('Location', '/calculator/');
      return respond(null, 301);
    }
    const route = Object.hasOwn(routes, url.pathname) && routes[url.pathname];
    if (!route) return respond(notFound, 404);
    if (!['GET', 'HEAD'].includes(request.method)) return respond('Method Not Allowed\n', 405);
    // Use the asset service's canonical extensionless lookup internally, not
    // a client redirect: .html URLs and relative file-preview refs stay valid.
    url.pathname = route.file.replace(/\.html$/, '');
    const asset = await env.ASSETS.fetch(new Request(url, request));
    const response = new Response(asset.body, asset);
    for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value);
    response.headers.delete('Access-Control-Allow-Origin');
    response.headers.delete('Cache-Control');
    if (route.cache && (asset.status === 200 || asset.status === 304)) {
      response.headers.set('Cache-Control', 'public, max-age=300');
    }
    return response;
  }
};