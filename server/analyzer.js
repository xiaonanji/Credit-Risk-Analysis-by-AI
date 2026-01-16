const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const { parse } = require('csv-parse/sync');

// Initialize AI clients
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

const ZM_DPD_BUCKET_EXPLANATION = `The CURRENT_BUCKET_ID and SOURCE_BUCKET_ID columns contain predefined DPD buckets. The buckets' meanings are:
- 'a.WO': written-off bucket. Sort order: 0
- 'b.Current': not in arrears. DPD <= 0 and arrears balance <= $0. Sort order: 10
- 'c.Low arrears balance': DPD > 0 but with less than $25 net balance. Group into this low balance arrears bucket. Sort order: 20
- 'd.Arrears days <= 0 with arrears balance': DPD <= 0 but with positive arrears balance. DPD is in conflict with Arrears balance. Group into a separate bucket. Sort order: 30
- 'e.01-30 DPD': 1 to 30 days past due (DPD) bucket. Sort order: 40
- 'f.31-60 DPD': 31 to 60 days past due (DPD) bucket. Sort order: 50
- 'g.61-90 DPD': 61 to 90 days past due (DPD) bucket. Sort order: 60
- 'h.91-120 DPD': 91 to 120 days past due (DPD) bucket. Sort order: 70
- 'i.121-150 DPD': 121 to 150 days past due (DPD) bucket. Sort order: 80
- 'j.151-180 DPD': 151 to 180 days past due (DPD) bucket. Sort order: 90
- 'k.181-360 DPD': 181 to 360 days past due (DPD) bucket. Sort order: 100
- 'l.>360 DPD': greater than 360 days past due (DPD) bucket. Sort order: 110
- 'z.None existing': the accounts are newly opened in the target month and don't exist in the previous month. Sort order: 999`;

const ZP_DPD_BUCKET_EXPLANATION = `The CURRENT_BUCKET_ID and SOURCE_BUCKET_ID columns contain predefined DPD buckets. The buckets' meanings are:
- 'a.WO': written-off bucket. Sort order: 0
- 'b.Current': not in arrears. DPD <= 0 and arrears balance <= $0. Sort order: 10
- 'c.Low arrears balance': DPD > 0 but with less than $25 net balance. Group into this low balance arrears bucket. Sort order: 20
- 'd.Arrears days <= 0 with arrears balance': DPD <= 0 but with positive arrears balance. DPD is in conflict with Arrears balance. Group into a separate bucket. Sort order: 30
- 'e.X MPD': 1 to 30 days past due (DPD) bucket. Sort order: 40
- 'f.1 MPD': 31 to 60 days past due (DPD), or 1 month past due bucket. Sort order: 50
- 'g.2 MPD': 61 to 90 days past due (DPD), or 2 months past due bucket. Sort order: 60
- 'h.3 MPD': 91 to 120 days past due (DPD), or 3 months past due bucket. Sort order: 70
- 'i.4 MPD': 121 to 150 days past due (DPD), or 4 months past due bucket. Sort order: 80
- 'j.5 MPD': 151 to 180 days past due (DPD), or 5 months past due bucket. Sort order: 90
- 'k.6 MPD': 181 to 360 days past due (DPD), or 6 months past due bucket. Sort order: 100
- 'l.>=7 MPD': greater than 360 days past due (DPD), or 7 months past due bucket. Sort order: 110
- 'z.None existing': the accounts are newly opened in the target month and don't exist in the previous month. Sort order: 999`;

// Base data explanation shared between prompts
const DATA_EXPLANATION = `[DATA EXPLANATION]
1. Data Purpose
This CSV represents a DPD (Days Past Due) transition fact table for consumer credit portfolios. It captures month-over-month movements of accounts and balances between delinquency buckets, enabling analysis such as roll rates, cure rates, flow-to-delinquency, and portfolio credit quality trends. The dataset may include multiple target (current) months, allowing longitudinal analysis.

2. Data Grain
- Each row represents an aggregated transition cell defined by: Portfolio x Target Month x Source DPD Bucket (prior month) x Current DPD Bucket (target month)
- For that transition, the row records: the number of accounts, and the total net balance that moved from the prior month's DPD bucket to the target month's DPD bucket. There is no account-level data in this table.

3. Column Descriptions
- PORTFOLIO_ID: Identifier for the credit portfolio / financial product. Each value corresponds to a distinct product type.
- MONTH_ID: The target (current) month of the transition, in YYYY-MM format. This is the month in which CURRENT_BUCKET_ID is observed.
- START_DATE: The first calendar date of the target month (YYYY-MM-DD).
- END_DATE: The last calendar date of the target month (YYYY-MM-DD).
- PREVIOUS_MONTH_ID: The immediately preceding month of MONTH_ID, in YYYY-MM format. This is the month in which SOURCE_BUCKET_ID is observed.
- CURRENT_BUCKET_ID: The account DPD bucket in the target month (MONTH_ID). Represents the ending delinquency state after transition.
- SOURCE_BUCKET_ID: The account DPD bucket in the previous month (PREVIOUS_MONTH_ID). Represents the starting delinquency state.
- NUM_ACCOUNTS: The count of distinct accounts that transitioned from SOURCE_BUCKET_ID in the previous month to CURRENT_BUCKET_ID in the target month.
- AMOUNT_NET_BALANCE: The total net outstanding balance (aggregated) of those accounts that made the same DPD transition. The balance is measured consistently across the portfolio and aligned with the target month.

{4. DPD Bucket Definitions}

5. Analytical Notes (Important for Interpretation)
- The table supports roll-rate and migration analysis, not account-level behavior.
- Rows where SOURCE_BUCKET_ID = CURRENT_BUCKET_ID represent accounts that remained in the same DPD bucket. Movements to lower DPD buckets indicate cures or improvements, while movements to higher buckets indicate deterioration. 
- Aggregations should always respect the full grain (portfolio, month, source bucket, current bucket) to avoid double counting.
- The report should be based on latest target month. Provide month-on-month and year-on-year comparison using other target months' data provided. Provide summary of each DPD bucket's movement trend. Highlight the improvements and deterioration of any specific bucket month-on-month and year-on-year.
- The roll rates can be calculated using balance-weighted definition.
- Focus on buckets with greater than $100000 net balance. Less focus on small buckets (buckets with less than $100000 net balance).
- Provide separate analysis from each portfolio (identified by PORTFOLIO_ID column).
- Written off accounts are not considered as “in-force”. Those accounts that are in written off bucket both in previous month and current month are cumulative historical written off accounts.
[END OF DATA EXPLANATION]

[QUESTION]
How would a group of experienced consumer credit risk analysts analyze the roll rate data and how would they summarize trends of each bucket? Please focus on the 2025-12 (Dec 2025) from MONTH_ID as latest month and use other months for month-on-month and year-on-year comparison. Provide insights on improvements and deterioration of specific buckets month-on-month and year-on-year. 
Format output as a well-structured HTML report with appropriate headers, bullet points, and tables where relevant. Make the report professional and actionable.
[END OF QUESTION]
`;

// Zip Pay (ZP) specific prompt
const ZP_PROMPT = DATA_EXPLANATION.replace('{4. DPD Bucket Definitions}', `4. DPD Bucket Definitions\n${ZP_DPD_BUCKET_EXPLANATION}`);

// Zip Money (ZM) specific prompt
const ZM_PROMPT = DATA_EXPLANATION.replace('{4. DPD Bucket Definitions}', `4. DPD Bucket Definitions\n${ZM_DPD_BUCKET_EXPLANATION}`);

// Map product types to their prompts
const PROMPTS = {
  ZP: ZP_PROMPT,
  ZM: ZM_PROMPT
};

async function analyzeCSV(filePath, productType, model = 'claude-opus') {
  const prompt = PROMPTS[productType];
  if (!prompt) {
    throw new Error(`Invalid product type: ${productType}. Must be 'ZP' or 'ZM'.`);
  }

  const fileContent = fs.readFileSync(filePath, 'utf-8');

  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true
  });

  const recordCount = records.length;
  const columns = records.length > 0 ? Object.keys(records[0]) : [];

  const dataContext = `
CSV Data Context:
- Total Records: ${recordCount}
- Columns: ${columns.join(', ')}
- Full Data:

${JSON.stringify(records, null, 2)}
`;

  const fullPrompt = `${prompt}\n\n${dataContext}`;
  let report;

  switch (model) {
    case 'claude-opus':
      const claudeMessage = await anthropic.messages.create({
        model: 'claude-opus-4-5-20251101',
        max_tokens: 100000,
        messages: [
          {
            role: 'user',
            content: fullPrompt
          }
        ]
      });
      report = claudeMessage.content[0].text;
      break;

    case 'gemini-pro':
      try {
        const geminiModel = genAI.getGenerativeModel({ model: 'gemini-3-pro-preview' });
        const geminiResult = await geminiModel.generateContent(fullPrompt);
        const geminiResponse = geminiResult.response;
        report = geminiResponse.text();
      } catch (geminiError) {
        console.error('Gemini API error:', geminiError);
        throw new Error(`Gemini API error: ${geminiError.message}`);
      }
      break;

    case 'gpt-5':
      const gptResponse = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 50000,
        messages: [
          { role: "user", content: fullPrompt }
        ],
      });
      report = gptResponse.choices[0].message.content;
      break;

    default:
      throw new Error(`Unknown model: ${model}`);
  }

  return report;
}

module.exports = { analyzeCSV };
