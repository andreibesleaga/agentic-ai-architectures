// @ts-nocheck — KaibanJS' published TypeScript types are loose (CJS default-export
// quirks, `any`-typed task results). The chapter is about the Kanban pattern itself,
// not about chasing third-party SDK types; keep the file untyped so the example
// reads as a clear pattern demonstration. The companion playground listing
// (`playground_code.js`) is pure JS for the same reason.
import { Agent, Task, Team } from 'kaibanjs';
import kaibanToolsPkg from '@kaibanjs/tools';
const { PdfSearch, Firecrawl } = (kaibanToolsPkg as any).default || kaibanToolsPkg;
import * as dotenv from 'dotenv';

// Load environment variables from .env if present
dotenv.config();

// ---------------------------------------------------------
// 1. Enterprise Tool Initialization
// ---------------------------------------------------------
// The KaibanJS data tools (PdfSearch, Firecrawl) fetch their source over HTTP,
// so the sample fixtures are referenced by their public raw-repo URL — not a
// local filesystem path, which `fetch()` cannot open. Override INVOICE_PDF_PATH
// / PRICING_XLS_URL in `.env` to point at your own hosted documents.
const SAMPLE_BASE_URL =
    'https://raw.githubusercontent.com/andreibesleaga/agentic-ai-architectures/main/examples/ch08-kanban-pattern/multi-agent-etl/samples';

// Initialize the PDF Semantic Search Tool for unstructured invoices.
const pdfSearchTool = new PdfSearch({
    file: process.env.INVOICE_PDF_PATH || `${SAMPLE_BASE_URL}/batch_001.pdf`
});

// Initialize a Web/Data scraping tool to act as our tabular data
// interface for legacy XLS/CSV endpoint extraction.
const spreadsheetScraper = new Firecrawl({
    apiKey: process.env.VITE_FIRECRAWL_API_KEY || process.env.FIRECRAWL_API_KEY || ''
}) as any;

// ---------------------------------------------------------
// 2. Specialized Agent Definitions
// ---------------------------------------------------------
const documentExtractor = new Agent({
    name: 'Extraction Alpha',
    role: 'Senior Document Parsing Specialist',
    goal: 'Accurately extract vendor entities, line items, and total costs from unstructured PDF invoices.',
    background: 'Expert in semantic search, financial document analysis, and handling unstructured data.',
    tools: [pdfSearchTool],
    llmConfig: { provider: 'openai', model: 'gpt-4o-mini' }
});

const spreadsheetAnalyzer = new Agent({
    name: 'Extraction Beta',
    role: 'Tabular Data Analyst',
    goal: 'Extract and analyze historical vendor pricing and procurement records from XLS/CSV endpoints.',
    background: 'Specialist in reading tabular data, identifying discrepancies, and processing spreadsheets.',
    tools: [spreadsheetScraper],
    llmConfig: { provider: 'openai', model: 'gpt-4o-mini' }
});

const dataTransformer = new Agent({
    name: 'Transform Delta',
    role: 'Data Normalization Engineer',
    goal: 'Cleanse raw extracted data from multiple sources and format it strictly into a predefined JSON schema.',
    background: 'Specialist in data integrity, ISO date formatting, currency normalization, and JSON serialization.',
    // Uses OpenAI gpt-4o: KaibanJS sends both `temperature` and `top_p` on every
    // call, a pairing newer Anthropic (Claude 4.x) models reject. gpt-4o accepts
    // both. To run this agent on Anthropic, pass a pre-built `llmInstance`
    // (a LangChain `ChatAnthropic` with only `temperature` set) instead of `llmConfig`.
    llmConfig: { provider: 'openai', model: 'gpt-4o' }
});

const complianceAuditor = new Agent({
    name: 'QA Gamma',
    role: 'Financial Compliance Auditor',
    goal: 'Review transformed JSON data for anomalies, ensure totals match, and prepare for database insertion.',
    background: 'Strict enterprise auditor ensuring no malformed or fraudulent data enters the ERP system.',
    llmConfig: { provider: 'openai', model: 'gpt-4o' }
});

// ---------------------------------------------------------
// 3. Task Definitions with Result Passing & HITL
// ---------------------------------------------------------
const pdfExtractionTask = new Task({
    title: 'PDF Invoice Extraction',
    description: `Access the provided PDF file using your tools. Extract the following information:
    1. Vendor Name and Address
    2. Invoice Date
    3. All Line Items (Description, Quantity, Unit Price, Total)
    4. Grand Total.
    Ensure absolutely no financial data is missed.`,
    expectedOutput: 'A detailed text summary of all extracted invoice data.',
    agent: documentExtractor
});

const xlsExtractionTask = new Task({
    title: 'XLS Procurement Record Extraction',
    description: `Access the tabular endpoint at ${process.env.PRICING_XLS_URL || `${SAMPLE_BASE_URL}/historical_pricing.xlsx`} using your tools. Retrieve the historical pricing
    records for the vendor identified in the invoice. Return the standard approved pricing for the items.`,
    expectedOutput: 'A structured list of historical approved prices for the vendor.',
    agent: spreadsheetAnalyzer
});

const transformationTask = new Task({
    title: 'Data Normalization and Reconciliation',
    description: `Take the raw PDF data: {taskResult:task1} and the XLS pricing data: {taskResult:task2}.
    1. Reconcile the data to ensure the invoice prices match the historical XLS prices.
    2. Cleanse the data (remove currency symbols, format dates to ISO 8601).
    3. Structure the final reconciled data EXACTLY as a valid JSON object.`,
    expectedOutput: 'A perfectly formatted, validated JSON string representing the reconciled invoice.',
    agent: dataTransformer
});

const validationAndLoadTask = new Task({
    title: 'Compliance Review and ERP Load Preparation',
    description: `Review the final JSON output: {taskResult:task3}. Verify that the Grand Total matches
    the mathematical sum of the line items. If it passes, output the final approved JSON payload.`,
    expectedOutput: 'The final, audited JSON payload ready for ERP loading.',
    agent: complianceAuditor,
    externalValidationRequired: true // Triggers the HITL Kanban Pause
});

// ---------------------------------------------------------
// 4. Team Orchestration and State Management
// ---------------------------------------------------------
const enterpriseEtlTeam = new Team({
    name: 'Enterprise Document Processing Pipeline',
    agents: [documentExtractor, spreadsheetAnalyzer, dataTransformer, complianceAuditor],
    tasks: [pdfExtractionTask, xlsExtractionTask, transformationTask, validationAndLoadTask],
    env: {
        OPENAI_API_KEY: process.env.VITE_OPENAI_API_KEY || process.env.OPENAI_API_KEY || '',
        FIRECRAWL_API_KEY: process.env.VITE_FIRECRAWL_API_KEY || process.env.FIRECRAWL_API_KEY || '',
        ANTHROPIC_API_KEY: process.env.VITE_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY || ''
    }
});

// ---------------------------------------------------------
// 5. Execution and Real-Time State Monitoring
// ---------------------------------------------------------
enterpriseEtlTeam.onWorkflowStatusChange((status) => {
    if (status === 'BLOCKED') {
        const pendingTasks = enterpriseEtlTeam.getTasksByStatus('AWAITING_VALIDATION');
        pendingTasks.forEach(task => {
            console.log(` Mandatory Human Intervention required for: ${task?.title}`);
            console.log(`Please review the payload before approving the database load.`);
            // In a real CLI environment, you would prompt the user here. For this script, we'll auto-aprove after a short delay to demonstrate moving forward, or leave it blocked.
            console.log(`[Auto-Approve Demo] Triggering validation approval automatically in 3 seconds...`);
            setTimeout(() => {
                enterpriseEtlTeam.validateTask(task.id);
            }, 3000);
        });
    }
});

console.log('Starting Extract, Transform, Load (ETL) pipeline...');

enterpriseEtlTeam.start()
   .then((output) => {
        console.log('--- ETL Pipeline Execution Complete ---');
        console.log('Final Database Payload:\n', output.result);
        // Fail loudly: an empty payload means the pipeline did not actually
        // produce data — exit non-zero so CI and shell callers can detect it
        // instead of the process silently exiting 0 on a null result.
        const payload = output.result;
        const noPayload =
            payload == null ||
            (typeof payload === 'string' && payload.trim() === '');
        if (noPayload) {
            console.error(
                `--- ETL Pipeline did NOT produce a payload (workflow status: ${output.status}) ---`
            );
            process.exitCode = 1;
        }
    })
   .catch((error) => {
        console.error('--- ETL Pipeline Failed ---', error);
        process.exitCode = 1;
    });
