require('fs').existsSync(require('path').join(__dirname, '..', '.env')) && require('fs').readFileSync(require('path').join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); });
module.exports = {
  APP_NAME: 'StudyHall', PORT: +process.env.PORT || 3000,
  DB: { host: process.env.DB_HOST || '127.0.0.1', port: +process.env.DB_PORT || 3306, user: process.env.DB_USER || 'root', password: process.env.DB_PASS || '', database: process.env.DB_NAME || 'study_hall' },
  JWT_SECRET: process.env.JWT_SECRET || 'change-me-in-production-please', COOKIE: 'sh_token', TOKEN_DAYS: 7,
  UPLOAD_DIR: require('path').join(__dirname, '..', 'uploads'), MAX_UPLOAD_MB: 8,
  TZ: process.env.TZ || 'Asia/Colombo',
};
