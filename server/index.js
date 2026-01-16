require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { analyzeCSV } = require('./analyzer');

// Debug: Check API key loading
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('WARNING: ANTHROPIC_API_KEY is not set!');
} else {
  console.log(`API Key loaded: ${apiKey.substring(0, 10)}...${apiKey.substring(apiKey.length - 4)} (length: ${apiKey.length})`);
}

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const reportsDir = path.join(__dirname, '../reports');
if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

const reportsIndexPath = path.join(reportsDir, 'index.json');

function loadReportsIndex() {
  if (fs.existsSync(reportsIndexPath)) {
    return JSON.parse(fs.readFileSync(reportsIndexPath, 'utf-8'));
  }
  return [];
}

function saveReportsIndex(index) {
  fs.writeFileSync(reportsIndexPath, JSON.stringify(index, null, 2));
}

function saveReport(report, productType, model) {
  const timestamp = new Date().toISOString();
  const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const filename = `${id}.html`;

  fs.writeFileSync(path.join(reportsDir, filename), report);

  const index = loadReportsIndex();
  index.unshift({
    id,
    filename,
    productType,
    model,
    createdAt: timestamp
  });
  saveReportsIndex(index);

  return id;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'upload-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.csv') {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  },
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.post('/api/analyze/:productType', upload.single('csvFile'), async (req, res) => {
  try {
    const { productType } = req.params;
    const model = req.body.model || 'claude-opus';

    if (!['ZP', 'ZM'].includes(productType)) {
      return res.status(400).json({ error: 'Invalid product type. Must be ZP or ZM.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = req.file.path;

    const report = await analyzeCSV(filePath, productType, model);

    fs.unlinkSync(filePath);

    const reportId = saveReport(report, productType, model);

    res.json({ report, reportId });
  } catch (error) {
    console.error('Analysis error:', error);

    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      error: 'Analysis failed',
      message: error.message
    });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Get list of saved reports
app.get('/api/reports', (req, res) => {
  const reports = loadReportsIndex();
  res.json({ reports });
});

// Get a specific report by ID
app.get('/api/reports/:id', (req, res) => {
  const { id } = req.params;
  const reports = loadReportsIndex();
  const reportMeta = reports.find(r => r.id === id);

  if (!reportMeta) {
    return res.status(404).json({ error: 'Report not found' });
  }

  const reportPath = path.join(reportsDir, reportMeta.filename);
  if (!fs.existsSync(reportPath)) {
    return res.status(404).json({ error: 'Report file not found' });
  }

  const report = fs.readFileSync(reportPath, 'utf-8');
  res.json({ report, meta: reportMeta });
});

// Delete a report by ID
app.delete('/api/reports/:id', (req, res) => {
  const { id } = req.params;
  const reports = loadReportsIndex();
  const reportIndex = reports.findIndex(r => r.id === id);

  if (reportIndex === -1) {
    return res.status(404).json({ error: 'Report not found' });
  }

  const reportMeta = reports[reportIndex];
  const reportPath = path.join(reportsDir, reportMeta.filename);

  if (fs.existsSync(reportPath)) {
    fs.unlinkSync(reportPath);
  }

  reports.splice(reportIndex, 1);
  saveReportsIndex(reports);

  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
