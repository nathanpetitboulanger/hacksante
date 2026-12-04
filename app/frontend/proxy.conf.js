// Dev proxy: /api -> the ASP.NET Core backend.
// Each worker can point at its own backend with API_PORT (default 5000).
const port = process.env.API_PORT || 5000;

module.exports = {
  '/api': {
    target: `http://localhost:${port}`,
    secure: false,
    changeOrigin: true,
    logLevel: 'warn',
  },
};
