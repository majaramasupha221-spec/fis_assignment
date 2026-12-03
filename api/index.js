const handler = require('../server/app.cjs');
module.exports = (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = url.searchParams.get('__route') || req.query?.__route;
    if (typeof route === 'string') {
        url.searchParams.delete('__route');
        req.url = '/api/' + route.replace(/^\/+/, '') + url.search;
    }
    return handler(req, res);
};
