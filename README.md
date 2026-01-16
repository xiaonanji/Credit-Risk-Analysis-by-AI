# Credit Risk Analysis by AI

A web application that allows you to upload CSV files and analyze credit risk using Claude AI. The analysis is presented as a professional markdown report that can be viewed in the browser and downloaded.

## Features

- Upload CSV files for analysis
- AI-powered credit risk analysis using Claude Sonnet 4.5
- Professional markdown reports with:
  - Executive summary
  - Data overview and quality assessment
  - Credit risk assessment with risk distribution
  - Statistical analysis
  - Risk factors identification
  - Actionable recommendations
- Download reports as markdown files
- Clean, modern UI with responsive design

## Tech Stack

- **Backend**: Node.js, Express
- **Frontend**: React
- **AI**: Claude API (Anthropic)
- **CSV Parsing**: csv-parse
- **Markdown Rendering**: react-markdown

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Claude API key from Anthropic

## Setup Instructions

### 1. Install Backend Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Edit `.env` and add your Claude API key:

```
ANTHROPIC_API_KEY=your_actual_api_key_here
PORT=3001
```

To get an API key:
1. Go to https://console.anthropic.com/
2. Sign up or log in
3. Navigate to API Keys section
4. Create a new API key

### 3. Install Frontend Dependencies

```bash
cd client
npm install
cd ..
```

### 4. Run the Application

From the root directory, run both backend and frontend:

```bash
npm run dev
```

This will start:
- Backend server on http://localhost:3001
- Frontend React app on http://localhost:3000

Alternatively, run them separately:

```bash
# Terminal 1 - Backend
npm run server

# Terminal 2 - Frontend
npm run client
```

## Usage

1. Open http://localhost:3000 in your browser
2. Click "Choose CSV file" and select a CSV file containing credit-related data
3. Click "Analyze CSV"
4. Wait for Claude to analyze the data (this may take 10-30 seconds)
5. View the generated report in the browser
6. Download the report as a markdown file if needed

## CSV File Format

The application can analyze any CSV file, but works best with credit-related data such as:
- Loan applications
- Credit scores
- Payment histories
- Financial metrics
- Customer data with credit indicators

Example columns might include:
- Customer ID
- Credit score
- Income
- Debt-to-income ratio
- Payment history
- Loan amount
- Default status

## Project Structure

```
Credit-Risk-Analysis-by-AI/
├── server/
│   ├── index.js          # Express server
│   └── analyzer.js       # Claude API integration
├── client/
│   ├── src/
│   │   ├── App.js        # Main React component
│   │   └── App.css       # Styles
│   └── public/
├── uploads/              # Temporary CSV storage (auto-created)
├── .env                  # Environment variables
├── .env.example          # Example environment file
├── .gitignore
├── package.json
└── README.md
```

## Security Notes

- CSV files are automatically deleted after analysis
- Never commit your `.env` file or API keys
- The application uses file size limits (10MB) to prevent abuse
- Only CSV files are accepted for upload

## Troubleshooting

**Error: "ANTHROPIC_API_KEY is not set"**
- Make sure you've created a `.env` file with your API key

**Error: "Only CSV files are allowed"**
- Ensure your file has a `.csv` extension

**Frontend can't connect to backend**
- Verify the backend is running on port 3001
- Check for CORS errors in the browser console

**Analysis taking too long**
- Large CSV files (thousands of rows) may take longer
- Claude processes up to 50 rows for detailed analysis

## Production Deployment

For production deployment:

1. Build the React frontend:
```bash
cd client
npm run build
```

2. Serve the built files with Express by adding this to `server/index.js`:
```javascript
app.use(express.static(path.join(__dirname, '../client/build')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/build/index.html'));
});
```

3. Set production environment variables
4. Deploy to your hosting platform (Heroku, AWS, etc.)

## License

ISC

## Contributing

Feel free to submit issues and enhancement requests!
