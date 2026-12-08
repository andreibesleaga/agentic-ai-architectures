// @ts-nocheck — KaibanJS' published TypeScript types are loose (CJS default-export
// quirks, `any`-typed task results). The chapter is about the Kanban pattern itself,
// not about chasing third-party SDK types; keep the file untyped so the example
// reads as a clear pattern demonstration. The companion playground listing
// (`playground_code.js`) is pure JS for the same reason.
import { Agent, Task, Team } from 'kaibanjs';
// `@kaibanjs/tools` ships two builds. Its ES-module build is the browser one
// (`PdfSearch` there expects a fetched file); the CommonJS build reads a local
// path under Node. `createRequire` selects the CommonJS build explicitly, so the
// choice no longer depends on how the TypeScript runner resolves the import.
import { createRequire } from 'node:module';
const { PdfSearch } = createRequire(import.meta.url)('@kaibanjs/tools');
// The package's `Firecrawl` tool (0.8.0) still calls Firecrawl's v1 API, retired
// on 10 December 2026. `./firecrawl-v2.ts` is the same tool on the v2 address.
import { Firecrawl } from './firecrawl-v2.js';
import * as dotenv from 'dotenv';

// Load environment variables from .env if present
dotenv.config();

// ---------------------------------------------------------
// 1. Enterprise Tool Initialization
// ---------------------------------------------------------
// Tool source wiring. Under Node, `PdfSearch` reads a LOCAL file (it only
// fetches over HTTP in a browser), so the invoice defaults to the bundled
// sample resolved from this file — the demo runs out of the box, no hosting
// needed. Override INVOICE_PDF_PATH to point at your own PDF. `Firecrawl`
// (the XLS leg) genuinely fetches a URL, so PRICING_XLS_URL must be a
// reachable endpoint; it defaults to the sample's public raw-repo URL (set
// your own hosted URL, or make the sample repo public, to run that leg live).
import { fileURLToPath } from 'node:url';
const SAMPLES_DIR = fileURLToPath(new URL('../samples', import.meta.url));
const SAMPLE_BASE_URL =
    'https://raw.githubusercontent.com/andreibesleaga/agentic-ai-architectures/main/examples/ch08-kanban-pattern/multi-agent-etl/samples';

// Initialize the PDF Semantic Search Tool for unstructured invoices.
const INVOICE_PDF = process.env.INVOICE_PDF_PATH || `${SAMPLES_DIR}/batch_001.pdf`;
const pdfSearchTool = new PdfSearch({ file: INVOICE_PDF });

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
    // The tool takes the file path as an argument on every call, so the task names it:
    // an agent that is not told the path stops and asks for it.
    description: `Access the PDF invoice at ${INVOICE_PDF} using your tools (pass this path as the tool's "file" argument). Extract the following information:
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
// Auto-approve the HITL validation gate after a short delay so the demo
// completes without interactive input. Set AUTO_APPROVE=0 to disable and
// require a real operator to call `enterpriseEtlTeam.validateTask(taskId)`.
const AUTO_APPROVE = process.env.AUTO_APPROVE !== '0';
const AUTO_APPROVE_DELAY_MS = Number(process.env.AUTO_APPROVE_DELAY_MS ?? 3000);

// Every auto-approve setTimeout is wrapped in a promise and collected here so
// the pipeline can await all pending timers instead of leaving dangling,
// un-awaited timer handles once the workflow reports completion.
const pendingAutoApprovals: Promise<void>[] = [];

enterpriseEtlTeam.onWorkflowStatusChange((status) => {
    if (status === 'BLOCKED') {
        const pendingTasks = enterpriseEtlTeam.getTasksByStatus('AWAITING_VALIDATION');
        pendingTasks.forEach(task => {
            console.log(` Mandatory Human Intervention required for: ${task?.title}`);
            console.log(`Please review the payload before approving the database load.`);

            if (!AUTO_APPROVE) {
                console.log(`[Manual Mode] AUTO_APPROVE=0 — call enterpriseEtlTeam.validateTask('${task.id}') to unblock.`);
                return;
            }

            // In a real CLI environment, you would prompt the user here. For this script, we
            // auto-approve after a short delay to demonstrate moving forward, or leave it blocked.
            console.log(`[Auto-Approve Demo] Triggering validation approval automatically in ${AUTO_APPROVE_DELAY_MS}ms...`);
            const approval = new Promise<void>((resolve) => {
                setTimeout(() => {
                    enterpriseEtlTeam.validateTask(task.id);
                    resolve();
                }, AUTO_APPROVE_DELAY_MS);
            });
            pendingAutoApprovals.push(approval);
        });
    }
});

console.log('Starting Extract, Transform, Load (ETL) pipeline...');

enterpriseEtlTeam.start()
   .then(async (output) => {
        // Ensure every auto-approve timer has actually fired (and its
        // validateTask() call landed) before treating the run as finished —
        // no dangling setTimeout handles left behind.
        await Promise.all(pendingAutoApprovals);

        // `start()` resolves at the human-validation pause (status BLOCKED, no
        // result yet). After an automatic approval the workflow runs on, so wait
        // for its final state and read the result from the team.
        if (pendingAutoApprovals.length > 0) {
            const settled = (status) => ['FINISHED', 'ERRORED', 'STOPPED'].includes(status);
            await new Promise<void>((resolve) => {
                if (settled(enterpriseEtlTeam.getWorkflowStatus())) return resolve();
                const unsubscribe = enterpriseEtlTeam.onWorkflowStatusChange((status) => {
                    if (settled(status)) { unsubscribe(); resolve(); }
                });
            });
        }
        const finalStatus = enterpriseEtlTeam.getWorkflowStatus();
        const finalResult = output.result ?? enterpriseEtlTeam.getWorkflowResult();

        console.log('--- ETL Pipeline Execution Complete ---');
        console.log('Final Database Payload:\n', finalResult);
        // Fail loudly: an empty payload means the pipeline did not actually
        // produce data — exit non-zero so CI and shell callers can detect it
        // instead of the process silently exiting 0 on a null result.
        const payload = finalResult;
        const noPayload =
            payload == null ||
            (typeof payload === 'string' && payload.trim() === '');
        if (noPayload) {
            console.error(
                `--- ETL Pipeline did NOT produce a payload (workflow status: ${finalStatus}) ---`
            );
            process.exitCode = 1;
        }
    })
   .catch((error) => {
        console.error('--- ETL Pipeline Failed ---', error);
        process.exitCode = 1;
    });
