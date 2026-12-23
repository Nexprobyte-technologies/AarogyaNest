/**
 * Minimal native Node.js router built directly on `node:http` request flow.
 * Supports the routing features this API relies on:
 *   - router.use([path], ...handlers) with middleware and mounted sub-routers
 *   - router.get/post/put/patch/delete(path, ...handlers)
 *   - :param path segments, optional trailing slash, case-insensitive paths
 *   - (req, res, next) handlers with sync/async error forwarding
 */
import { ApiError } from '../utils/http.js';
import { logError } from '../utils/safeLog.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const flatten = (items) => items.flat(Infinity).filter((item) => item !== undefined && item !== null);

function normalizePath(path) {
  if (!path || path === '/') return '/';
  const value = String(path);
  return value.startsWith('/') ? value : `/${value}`;
}

function normalizePrefix(path) {
  const normalized = normalizePath(path);
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : '/';
}

function joinPaths(prefix, path) {
  const base = normalizePrefix(prefix);
  const next = normalizePath(path);
  if (base === '/') return next;
  if (next === '/') return base;
  return `${base}${next.startsWith('/') ? next : `/${next}`}`;
}

function compileRoute(path) {
  const normalized = normalizePath(path);
  const routePath = normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized;
  const keys = [];

  if (routePath === '/') {
    return { regex: /^\/?$/i, keys };
  }

  const source = routePath
    .split('/')
    .slice(1)
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return escapeRegex(segment);
    })
    .join('/');

  return { regex: new RegExp(`^/${source}/?$`, 'i'), keys };
}

function matchPrefix(prefix, pathname) {
  if (prefix === '/') return true;
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const lowerPath = normalized.toLowerCase();
  const lowerPrefix = prefix.toLowerCase();
  return lowerPath === lowerPrefix || lowerPath.startsWith(`${lowerPrefix}/`);
}

class NativeRouter {
  constructor() {
    this.stack = [];
  }

  _addRoute(method, path, handlers) {
    const compiled = compileRoute(path);
    this.stack.push({
      type: 'route',
      method,
      path: normalizePath(path),
      regex: compiled.regex,
      keys: compiled.keys,
      handlers: flatten(handlers),
    });
    return this;
  }

  get(path, ...handlers) {
    return this._addRoute('GET', path, handlers);
  }

  post(path, ...handlers) {
    return this._addRoute('POST', path, handlers);
  }

  put(path, ...handlers) {
    return this._addRoute('PUT', path, handlers);
  }

  patch(path, ...handlers) {
    return this._addRoute('PATCH', path, handlers);
  }

  delete(path, ...handlers) {
    return this._addRoute('DELETE', path, handlers);
  }

  use(...args) {
    let path = '/';
    if (typeof args[0] === 'string') {
      path = args.shift();
    }

    for (const handler of flatten(args)) {
      if (handler instanceof NativeRouter) {
        for (const entry of handler.stack) {
          const mountedPath = joinPaths(path, entry.path);
          if (entry.type === 'route') {
            this._addRoute(entry.method, mountedPath, entry.handlers);
          } else {
            this.stack.push({
              type: 'use',
              path: mountedPath,
              prefix: normalizePrefix(mountedPath),
              handlers: entry.handlers,
            });
          }
        }
      } else if (typeof handler === 'function') {
        const mountedPath = normalizePath(path);
        this.stack.push({
          type: 'use',
          path: mountedPath,
          prefix: normalizePrefix(mountedPath),
          handlers: [handler],
        });
      } else {
        throw new TypeError('Router handlers must be functions or Router instances.');
      }
    }

    return this;
  }

  /**
   * Match and run the router stack for a request.
   * `onDone` runs when no layer produced a response (used for 404s).
   * `onError` receives any thrown/rejected error (used for error responses).
   */
  dispatch(req, res, { onDone, onError }) {
    const stack = this.stack;
    let layerIndex = 0;
    let failed = false;
    let finished = false;

    const fail = (err) => {
      if (failed || finished) return;
      failed = true;
      onError(err);
    };

    const complete = () => {
      if (failed || finished) return;
      finished = true;
      onDone();
    };

    const responseEnded = () => Boolean(res.writableEnded || res.destroyed);

    const invokeHandler = (handler, next) => {
      let called = false;
      const done = (err) => {
        if (called) return;
        called = true;
        if (err) {
          fail(err);
          return;
        }
        if (!responseEnded()) next();
      };

      try {
        const result = handler(req, res, done);
        if (result && typeof result.then === 'function') {
          result.then(undefined, (err) => {
            if (!called) {
              called = true;
              fail(err);
            } else {
              logError('[api] late async error', err);
            }
          });
        }
      } catch (err) {
        if (!called) {
          called = true;
          fail(err);
        } else {
          fail(err);
        }
      }
    };

    const runHandlers = (handlers, index, after) => {
      if (failed || finished || responseEnded()) return;
      if (index >= handlers.length) {
        after();
        return;
      }
      invokeHandler(handlers[index], () => runHandlers(handlers, index + 1, after));
    };

    const nextLayer = () => {
      if (failed || finished || responseEnded()) return;

      while (layerIndex < stack.length) {
        const layer = stack[layerIndex];
        layerIndex += 1;

        if (layer.type === 'use') {
          if (!matchPrefix(layer.prefix, req.path)) continue;
          runHandlers(layer.handlers, 0, nextLayer);
          return;
        }

        const methodMatches =
          req.method === layer.method || (req.method === 'HEAD' && layer.method === 'GET');
        if (!methodMatches) continue;

        const match = layer.regex.exec(req.path);
        if (!match) continue;

        const params = {};
        try {
          for (let i = 0; i < layer.keys.length; i += 1) {
            params[layer.keys[i]] = decodeURIComponent(match[i + 1]);
          }
        } catch {
          fail(new ApiError(400, 'INVALID_URL', 'The request URL contains invalid encoding.'));
          return;
        }

        req.params = params;
        runHandlers(layer.handlers, 0, nextLayer);
        return;
      }

      complete();
    };

    nextLayer();
  }
}

/** Callable without `new` so existing `Router()` usage keeps working. */
export function Router() {
  return new NativeRouter();
}
