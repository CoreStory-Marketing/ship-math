'use strict';
function browserTransport(window) {
  class XMLHttpRequest {
    open(method, url) { this.method = method; this.url = url; }
    send(body) { this.body = body; this.sent = true; }
    abort() { this.aborted = true; }
  }
  window.fetch = async () => new Response('', { status: 200 });
  window.navigator ||= {};
  window.navigator.sendBeacon = () => true;
  return { navigator: window.navigator, location: window.location,
    XMLHttpRequest, AbortController, Response, Promise, Set, WeakMap };
}
module.exports = { browserTransport };