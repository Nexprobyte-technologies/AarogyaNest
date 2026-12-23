import { createRequestHandler } from '../src/app.js';

/**
 * Vercel Node.js serverless function entry point.
 * Uses the same native `node:http` request handler as the standalone server.
 */
const handleRequest = createRequestHandler();

export default function handler(req, res) {
  return handleRequest(req, res);
}
