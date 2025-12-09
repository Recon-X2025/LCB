/**
 * Generate Enterprise Runbook PDF
 * Converts markdown runbook to PDF
 */

import { readFile, writeFile } from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

async function generatePDF() {
  try {
    console.log('Generating Enterprise Runbook PDF...');

    // Try using pandoc if available
    try {
      await execAsync('which pandoc');
      
      const runbookPath = './docs/ENTERPRISE_RUNBOOK.md';
      const outputPath = './docs/ENTERPRISE_RUNBOOK.pdf';
      
      await execAsync(
        `pandoc ${runbookPath} -o ${outputPath} --pdf-engine=wkhtmltopdf -V geometry:margin=1in`
      );
      
      console.log(`✓ PDF generated: ${outputPath}`);
    } catch (err) {
      // Fallback: Generate HTML version
      console.log('Pandoc not found, generating HTML version...');
      
      const runbookContent = await readFile('./docs/ENTERPRISE_RUNBOOK.md', 'utf-8');
      
      // Simple markdown to HTML conversion
      const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Enterprise Runbook - Local Cloud in a Box</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      line-height: 1.6;
    }
    h1 { color: #333; border-bottom: 2px solid #333; }
    h2 { color: #555; margin-top: 30px; }
    h3 { color: #777; }
    code {
      background: #f4f4f4;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: monospace;
    }
    pre {
      background: #f4f4f4;
      padding: 10px;
      border-radius: 5px;
      overflow-x: auto;
    }
    blockquote {
      border-left: 4px solid #ddd;
      padding-left: 15px;
      margin-left: 0;
      color: #666;
    }
  </style>
</head>
<body>
${markdownToHTML(runbookContent)}
</body>
</html>
      `;
      
      await writeFile('./docs/ENTERPRISE_RUNBOOK.html', html);
      console.log('✓ HTML version generated: ./docs/ENTERPRISE_RUNBOOK.html');
      console.log('  (Convert to PDF using browser print or pandoc)');
    }
  } catch (err) {
    console.error('Error generating PDF:', err.message);
    process.exit(1);
  }
}

function markdownToHTML(markdown) {
  // Simple markdown to HTML converter
  return markdown
    .replace(/^# (.*$)/gim, '<h1>$1</h1>')
    .replace(/^## (.*$)/gim, '<h2>$1</h2>')
    .replace(/^### (.*$)/gim, '<h3>$1</h3>')
    .replace(/^\*\*(.*)\*\*/gim, '<strong>$1</strong>')
    .replace(/^`(.*)`$/gim, '<code>$1</code>')
    .replace(/```([\s\S]*?)```/gim, '<pre><code>$1</code></pre>')
    .replace(/\n/g, '<br>\n');
}

generatePDF();

