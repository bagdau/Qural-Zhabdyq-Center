'use strict';

const { handleApi } = require('../lib/http');
const { makeAuth } = require('../lib/auth');

const runtime = process.env;
const local = runtime.NODE_ENV === 'development'
  && (!runtime.VERCEL_ENV || runtime.VERCEL_ENV === 'development');
const auth = makeAuth(runtime, !local);

module.exports = (req, res) => {
  const url = new URL(req.url, 'https://campusasset.invalid');
  const route = url.searchParams.get('__campusasset_route');
  const pathname = url.pathname === '/api/dispatch' && route
    ? '/api/' + route : url.pathname;
  return handleApi(req, res, pathname, auth);
};
