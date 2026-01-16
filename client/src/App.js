import React, { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import './App.css';

const AI_MODELS = [
  { id: 'claude-opus', name: 'Claude Opus 4.5', provider: 'Anthropic' },
  { id: 'gemini-pro', name: 'Gemini 3 Pro', provider: 'Google' },
  { id: 'gpt-5', name: 'GPT-5.2', provider: 'OpenAI' }
];

function App() {
  const [zpFile, setZpFile] = useState(null);
  const [zmFile, setZmFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [report, setReport] = useState('');
  const [reportProduct, setReportProduct] = useState(null);
  const [reportModel, setReportModel] = useState(null);
  const [error, setError] = useState('');
  const [selectedModel, setSelectedModel] = useState('claude-opus');
  const [savedReports, setSavedReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);

  const fetchSavedReports = async () => {
    try {
      setLoadingReports(true);
      const response = await fetch('http://localhost:3001/api/reports');
      const data = await response.json();
      setSavedReports(data.reports || []);
    } catch (err) {
      console.error('Failed to fetch saved reports:', err);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    fetchSavedReports();
  }, []);

  const loadSavedReport = async (reportId) => {
    try {
      setLoading(true);
      setError('');
      const response = await fetch(`http://localhost:3001/api/reports/${reportId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to load report');
      }

      setReport(data.report);
      setReportProduct(data.meta.productType);
      setReportModel(data.meta.model);
    } catch (err) {
      setError(err.message || 'Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const deleteSavedReport = async (reportId, e) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this report?')) {
      return;
    }

    try {
      const response = await fetch(`http://localhost:3001/api/reports/${reportId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        fetchSavedReports();
      }
    } catch (err) {
      console.error('Failed to delete report:', err);
    }
  };

  const formatDate = (isoString) => {
    const date = new Date(isoString);
    return date.toLocaleString();
  };

  const getModelName = (modelId) => {
    const model = AI_MODELS.find(m => m.id === modelId);
    return model ? model.name : modelId;
  };

  const handleFileChange = (e, productType) => {
    const selectedFile = e.target.files[0];
    if (selectedFile && selectedFile.name.endsWith('.csv')) {
      if (productType === 'ZP') {
        setZpFile(selectedFile);
      } else {
        setZmFile(selectedFile);
      }
      setError('');
    } else {
      if (productType === 'ZP') {
        setZpFile(null);
      } else {
        setZmFile(null);
      }
      setError('Please select a valid CSV file');
    }
  };

  const handleSubmit = async (e, productType) => {
    e.preventDefault();

    const file = productType === 'ZP' ? zpFile : zmFile;

    if (!file) {
      setError('Please select a CSV file');
      return;
    }

    setLoading(true);
    setActiveProduct(productType);
    setError('');
    setReport('');
    setReportProduct(null);

    const formData = new FormData();
    formData.append('csvFile', file);
    formData.append('model', selectedModel);

    try {
      const response = await fetch(`http://localhost:3001/api/analyze/${productType}`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Analysis failed');
      }

      setReport(data.report);
      setReportProduct(productType);
      setReportModel(selectedModel);
      fetchSavedReports();
    } catch (err) {
      setError(err.message || 'Failed to analyze CSV. Please try again.');
    } finally {
      setLoading(false);
      setActiveProduct(null);
    }
  };

  const downloadReport = () => {
    const productName = reportProduct === 'ZP' ? 'zip-pay' : 'zip-money';
    const blob = new Blob([report], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${productName}-credit-risk-report.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const productNames = {
    ZP: 'Zip Pay',
    ZM: 'Zip Money'
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Credit Risk Analysis by AI</h1>
        <p>Upload CSV files to analyze credit risk using AI</p>
      </header>

      <main className="App-main">
        {/* Model Selector */}
        <div className="model-selector-section">
          <label htmlFor="model-select" className="model-label">Select AI Model:</label>
          <select
            id="model-select"
            className="model-select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={loading}
          >
            {AI_MODELS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} ({model.provider})
              </option>
            ))}
          </select>
        </div>

        <div className="products-container">
          {/* Zip Pay Section */}
          <div className="upload-section product-section">
            <h3 className="product-title zp-title">Zip Pay (ZP)</h3>
            <form onSubmit={(e) => handleSubmit(e, 'ZP')}>
              <div className="file-input-wrapper">
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => handleFileChange(e, 'ZP')}
                  id="zp-file-input"
                  className="file-input"
                  disabled={loading}
                />
                <label htmlFor="zp-file-input" className="file-label">
                  {zpFile ? zpFile.name : 'Choose CSV file for Zip Pay'}
                </label>
              </div>

              <button
                type="submit"
                className="analyze-button zp-button"
                disabled={!zpFile || loading}
              >
                {loading && activeProduct === 'ZP' ? 'Analyzing...' : 'Analyze Zip Pay'}
              </button>
            </form>
          </div>

          {/* Zip Money Section */}
          <div className="upload-section product-section">
            <h3 className="product-title zm-title">Zip Money (ZM)</h3>
            <form onSubmit={(e) => handleSubmit(e, 'ZM')}>
              <div className="file-input-wrapper">
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => handleFileChange(e, 'ZM')}
                  id="zm-file-input"
                  className="file-input"
                  disabled={loading}
                />
                <label htmlFor="zm-file-input" className="file-label">
                  {zmFile ? zmFile.name : 'Choose CSV file for Zip Money'}
                </label>
              </div>

              <button
                type="submit"
                className="analyze-button zm-button"
                disabled={!zmFile || loading}
              >
                {loading && activeProduct === 'ZM' ? 'Analyzing...' : 'Analyze Zip Money'}
              </button>
            </form>
          </div>
        </div>

        {/* Saved Reports Section */}
        {savedReports.length > 0 && (
          <div className="saved-reports-section">
            <h3>Saved Reports</h3>
            {loadingReports ? (
              <p>Loading reports...</p>
            ) : (
              <div className="saved-reports-list">
                {savedReports.map((r) => (
                  <div
                    key={r.id}
                    className="saved-report-item"
                    onClick={() => loadSavedReport(r.id)}
                  >
                    <div className="saved-report-info">
                      <span className={`product-badge ${r.productType.toLowerCase()}`}>
                        {productNames[r.productType]}
                      </span>
                      <span className="model-badge">{getModelName(r.model)}</span>
                      <span className="report-date">{formatDate(r.createdAt)}</span>
                    </div>
                    <button
                      className="delete-report-btn"
                      onClick={(e) => deleteSavedReport(r.id, e)}
                      title="Delete report"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="error-message">
            {error}
          </div>
        )}

        {loading && (
          <div className="loading-section">
            <div className="spinner"></div>
            <p>{AI_MODELS.find(m => m.id === selectedModel)?.name} is analyzing your {productNames[activeProduct]} data... This may take a moment.</p>
          </div>
        )}

        {report && !loading && (
          <div className="report-section">
            <div className="report-header">
              <h2>{productNames[reportProduct]} Analysis Report</h2>
              <span className="report-model-info">Generated by {getModelName(reportModel)}</span>
              <button onClick={downloadReport} className="download-button">
                Download Report
              </button>
            </div>
            <div
              className="html-content"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(report) }}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
