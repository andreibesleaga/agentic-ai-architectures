import { Agent, Task, Team } from 'kaibanjs';
import { PdfSearch, Firecrawl } from '@kaibanjs/tools';

// ---------------------------------------------------------
// 1. Enterprise Tool Initialization
// ---------------------------------------------------------
// Initialize the PDF Semantic Search Tool for unstructured invoices.
// PdfSearch fetches the document over HTTP, so `file` must be a URL.
const pdfSearchTool = new PdfSearch({
    file: 'https://raw.githubusercontent.com/andreibesleaga/agentic-ai-architectures/main/examples/ch08-kanban-pattern/multi-agent-etl/samples/batch_001.pdf'
});

// Initialize a Web/Data scraping tool to act as our tabular data
// interface for legacy XLS/CSV endpoint extraction.
const spreadsheetScraper = new Firecrawl({});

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
    // gpt-4o: KaibanJS sends both `temperature` and `top_p`, which newer
    // Anthropic (Claude 4.x) models reject; OpenAI models accept both.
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
    description: `Access the tabular endpoint at https://raw.githubusercontent.com/andreibesleaga/agentic-ai-architectures/main/examples/ch08-kanban-pattern/multi-agent-etl/samples/historical_pricing.xlsx using your tools. Retrieve the historical pricing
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
        OPENAI_API_KEY: 'your_openai_api_key_here',
        ANTHROPIC_API_KEY: 'your_anthropic_api_key_here',
        FIRECRAWL_API_KEY: 'your_firecrawl_api_key_here'
    }
});

// ---------------------------------------------------------
// 5. Execution and Real-Time State Monitoring
// ---------------------------------------------------------
enterpriseEtlTeam.onWorkflowStatusChange((status) => {
    if (status === 'BLOCKED') {
        const pendingTasks = enterpriseEtlTeam.getTasksByStatus('AWAITING_VALIDATION');
        pendingTasks.forEach(task => {
            console.log(` Mandatory Human Intervention required for: ${task.title}`);
            console.log(`Please review the payload on the visual board before approving the database load.`);
        });
    }
});

// Playground requires the team variable to be exported or just declared as 'team' 
// depending on its environment. If 'export' is not allowed, we just declare the team as an expression
// or use window.team = enterpriseEtlTeam;
const team = enterpriseEtlTeam;
team;
