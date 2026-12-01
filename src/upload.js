const multer = require('multer'), path = require('path'), crypto = require('crypto'), cfg = require('./config'), { bad } = require('./util');
const OK = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.md', '.zip', '.png', '.jpg', '.jpeg', '.csv', '.py', '.js', '.html', '.css', '.sql']);
const make = dir => multer({ storage: multer.diskStorage({ destination: path.join(cfg.UPLOAD_DIR, dir), filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + path.extname(f.originalname).toLowerCase()) }),
  limits: { fileSize: cfg.MAX_UPLOAD_MB * 1048576, files: 1 }, fileFilter: (req, f, cb) => OK.has(path.extname(f.originalname).toLowerCase()) ? cb(null, true) : cb(bad('That file type is not allowed. Allowed: ' + [...OK].join(' '))) });
module.exports = { lesson: make('lessons').single('file'), submission: make('submissions').single('file') };
