const fs = require('fs');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');

// 1. Generate PDF
const doc = new PDFDocument();
doc.pipe(fs.createWriteStream('batch_001.pdf'));

doc.fontSize(20).text('INVOICE', { align: 'center' });
doc.moveDown();

doc.fontSize(12).text('Vendor Name: Acme Corp');
doc.text('Address: 123 Industrial Way, Factoria, CA 90210');
doc.text('Invoice Date: 2026-03-30');
doc.moveDown();

doc.text('Line Items:');
doc.text('- Super Widget (Qty: 10, Unit Price: $50.00, Total: $500.00)');
doc.text('- Ultra Sprocket (Qty: 5, Unit Price: $100.00, Total: $500.00)');
doc.text('- Mega Cog (Qty: 2, Unit Price: $250.00, Total: $500.00)');
doc.moveDown();

doc.fontSize(14).text('Grand Total: $1500.00', { underline: true });
doc.end();

console.log('Created batch_001.pdf');

// 2. Generate Excel file
const pricingData = [
    { Vendor: 'Acme Corp', Item: 'Super Widget', Approved_Unit_Price: 50.00 },
    { Vendor: 'Acme Corp', Item: 'Ultra Sprocket', Approved_Unit_Price: 100.00 },
    { Vendor: 'Acme Corp', Item: 'Mega Cog', Approved_Unit_Price: 250.00 },
    { Vendor: 'Global Ind', Item: 'Standard Widget', Approved_Unit_Price: 20.00 }
];

(async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Historical_Pricing');

    worksheet.columns = [
        { header: 'Vendor', key: 'Vendor' },
        { header: 'Item', key: 'Item' },
        { header: 'Approved_Unit_Price', key: 'Approved_Unit_Price' }
    ];

    pricingData.forEach(row => worksheet.addRow(row));

    await workbook.xlsx.writeFile('historical_pricing.xlsx');
    console.log('Created historical_pricing.xlsx');
})().catch(err => {
    console.error('Failed to generate Excel file:', err);
    process.exit(1);
});
