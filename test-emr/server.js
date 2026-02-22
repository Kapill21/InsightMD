/**
 * InsightMD Test FHIR Server
 *
 * A zero-dependency Node.js server that receives FHIR Bundle exports and
 * displays the SOAP note data clearly — no Docker required.
 *
 * Usage:
 *   node test-emr/server.js
 *
 * Then configure the app's FHIR Base URL to:
 *   http://localhost:8080/fhir
 *
 * Open http://localhost:8080 in your browser for a live web UI.
 */

const http = require('http');
const { Buffer } = require('buffer');

const PORT = 8080;

let lastDecoded = null;

// ---------------------------------------------------------------------------
// Bundle extraction
// ---------------------------------------------------------------------------

function extractSoapData(bundle) {
  const entries = bundle.entry ?? [];

  const patient = entries.find((e) => e.resource?.resourceType === 'Patient')?.resource ?? null;
  const encounter = entries.find((e) => e.resource?.resourceType === 'Encounter')?.resource ?? null;
  const conditions = entries
    .filter((e) => e.resource?.resourceType === 'Condition')
    .map((e) => e.resource);
  const observations = entries
    .filter((e) => e.resource?.resourceType === 'Observation')
    .map((e) => e.resource);
  const docRef =
    entries.find((e) => e.resource?.resourceType === 'DocumentReference')?.resource ?? null;

  let soapText = null;
  const attachmentData = docRef?.content?.[0]?.attachment?.data;
  if (attachmentData) {
    soapText = Buffer.from(attachmentData, 'base64').toString('utf8');
  }

  return { patient, encounter, conditions, observations, soapText, receivedAt: new Date() };
}

// ---------------------------------------------------------------------------
// Console output
// ---------------------------------------------------------------------------

function formatForConsole(d) {
  const lines = [];
  const hr = '─'.repeat(60);

  lines.push('\n' + hr);
  lines.push('  RECEIVED FHIR BUNDLE  ' + d.receivedAt.toLocaleTimeString());
  lines.push(hr);

  if (d.patient) {
    const name = d.patient.name?.[0]?.text ?? 'Unknown';
    const mrn = d.patient.identifier?.[0]?.value ?? 'N/A';
    lines.push(`\nPATIENT : ${name}  (MRN: ${mrn})`);
    lines.push(`         Gender: ${d.patient.gender ?? 'N/A'}  |  DOB: ${d.patient.birthDate ?? 'N/A'}`);
  }

  if (d.encounter) {
    const reason = d.encounter.reasonCode?.[0]?.text ?? 'N/A';
    lines.push(`\nENCOUNTER : ${reason}`);
    if (d.encounter.period) {
      lines.push(`           ${d.encounter.period.start ?? '?'} → ${d.encounter.period.end ?? '?'}`);
    }
  }

  if (d.conditions.length > 0) {
    lines.push('\nCONDITIONS:');
    for (const c of d.conditions) {
      const text = c.code?.coding?.[0]?.display ?? c.code?.text ?? 'Unknown';
      const icd = c.code?.coding?.[0]?.code;
      lines.push(`  • ${text}${icd ? `  [${icd}]` : ''}`);
    }
  }

  if (d.observations.length > 0) {
    lines.push('\nOBSERVATIONS:');
    for (const o of d.observations) {
      const label = o.code?.text ?? o.code?.coding?.[0]?.display ?? 'Unknown';
      const value = o.valueQuantity
        ? `${o.valueQuantity.value}${o.valueQuantity.unit ? ' ' + o.valueQuantity.unit : ''}`
        : String(o.valueString ?? '');
      lines.push(`  • ${label}: ${value}`);
    }
  }

  if (d.soapText) {
    lines.push('\nSOAP NOTE + TRANSCRIPT:');
    lines.push('·'.repeat(40));
    lines.push(d.soapText);
    lines.push('·'.repeat(40));
  }

  lines.push('');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// FHIR metadata response (satisfies connection test)
// ---------------------------------------------------------------------------

function handleMetadata(res) {
  console.log('[GET ] /fhir/metadata — connection test');
  const body = JSON.stringify({
    resourceType: 'CapabilityStatement',
    status: 'active',
    date: new Date().toISOString(),
    kind: 'instance',
    fhirVersion: '4.0.1',
    software: { name: 'InsightMD Test FHIR Server', version: '1.0.0' },
    format: ['application/fhir+json'],
  });
  res.writeHead(200, { 'Content-Type': 'application/fhir+json' });
  res.end(body);
}

// ---------------------------------------------------------------------------
// Web UI
// ---------------------------------------------------------------------------

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWebUI() {
  const d = lastDecoded;

  let content = '';

  if (!d) {
    content = '<p class="empty">No bundle received yet. Run an export from the app.</p>';
  } else {
    if (d.patient) {
      content += `
      <section class="card">
        <h2>Patient</h2>
        <table>
          <tr><th>Name</th><td>${esc(d.patient.name?.[0]?.text)}</td></tr>
          <tr><th>MRN</th><td>${esc(d.patient.identifier?.[0]?.value)}</td></tr>
          <tr><th>Gender</th><td>${esc(d.patient.gender)}</td></tr>
          <tr><th>Date of Birth</th><td>${esc(d.patient.birthDate)}</td></tr>
        </table>
      </section>`;
    }

    if (d.encounter) {
      content += `
      <section class="card">
        <h2>Encounter</h2>
        <table>
          <tr><th>Reason</th><td>${esc(d.encounter.reasonCode?.[0]?.text)}</td></tr>
          <tr><th>Start</th><td>${esc(d.encounter.period?.start)}</td></tr>
          <tr><th>End</th><td>${esc(d.encounter.period?.end)}</td></tr>
          <tr><th>Class</th><td>${esc(d.encounter.class?.code)}</td></tr>
        </table>
      </section>`;
    }

    if (d.conditions.length > 0) {
      const rows = d.conditions
        .map((c) => {
          const text = c.code?.coding?.[0]?.display ?? c.code?.text ?? 'Unknown';
          const icd = c.code?.coding?.[0]?.code ?? '';
          return `<tr><td>${esc(text)}</td><td>${esc(icd)}</td></tr>`;
        })
        .join('');
      content += `
      <section class="card">
        <h2>Conditions</h2>
        <table>
          <tr><th>Display</th><th>ICD-10</th></tr>
          ${rows}
        </table>
      </section>`;
    }

    if (d.observations.length > 0) {
      const rows = d.observations
        .map((o) => {
          const label = o.code?.text ?? o.code?.coding?.[0]?.display ?? 'Unknown';
          const value = o.valueQuantity
            ? `${o.valueQuantity.value}${o.valueQuantity.unit ? ' ' + o.valueQuantity.unit : ''}`
            : String(o.valueString ?? '');
          return `<tr><td>${esc(label)}</td><td>${esc(value)}</td></tr>`;
        })
        .join('');
      content += `
      <section class="card">
        <h2>Observations</h2>
        <table>
          <tr><th>Measurement</th><th>Value</th></tr>
          ${rows}
        </table>
      </section>`;
    }

    if (d.soapText) {
      content += `
      <section class="card">
        <h2>SOAP Note &amp; Transcript</h2>
        <pre>${esc(d.soapText)}</pre>
      </section>`;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="refresh" content="3">
  <title>InsightMD Test FHIR Server</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #f3f4f6; margin: 0; padding: 24px; color: #111827; }
    header { margin-bottom: 24px; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #1d4ed8; }
    .meta { font-size: 13px; color: #6b7280; }
    .badge { display: inline-block; background: #dcfce7; color: #15803d; font-size: 11px; font-weight: 700;
             padding: 2px 8px; border-radius: 99px; margin-left: 6px; vertical-align: middle; }
    .card { background: #fff; border-radius: 10px; padding: 20px 24px; margin-bottom: 16px;
            box-shadow: 0 1px 3px rgba(0,0,0,.07); }
    .card h2 { margin: 0 0 14px; font-size: 15px; font-weight: 600; color: #374151;
               padding-bottom: 10px; border-bottom: 1px solid #e5e7eb; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { text-align: left; color: #6b7280; font-weight: 500; padding: 5px 16px 5px 0; width: 170px; }
    td { padding: 5px 0; color: #111827; }
    tr + tr th, tr + tr td { border-top: 1px solid #f9fafb; }
    pre { margin: 0; white-space: pre-wrap; font-family: 'Courier New', Courier, monospace;
          font-size: 13px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;
          padding: 14px; line-height: 1.65; color: #1f2937; }
    .empty { color: #9ca3af; font-style: italic; font-size: 14px; }
    footer { font-size: 12px; color: #9ca3af; margin-top: 8px; }
  </style>
</head>
<body>
  <header>
    <h1>InsightMD Test FHIR Server <span class="badge">RUNNING</span></h1>
    <p class="meta">
      FHIR endpoint: <strong>http://localhost:${PORT}/fhir</strong>
      &nbsp;·&nbsp; Auto-refreshes every 3 s
      ${d ? `&nbsp;·&nbsp; Last bundle: <strong>${esc(d.receivedAt.toLocaleTimeString())}</strong>` : ''}
    </p>
  </header>
  ${content}
  <footer>Checked at ${new Date().toLocaleTimeString()}</footer>
</body>
</html>`;
}

function handleWebUI(res) {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(buildWebUI());
}

// ---------------------------------------------------------------------------
// Bundle POST handler
// ---------------------------------------------------------------------------

function handleBundlePost(req, res) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    try {
      const bundle = JSON.parse(body);
      lastDecoded = extractSoapData(bundle);
      console.log(formatForConsole(lastDecoded));

      const entryCount = (bundle.entry ?? []).length;
      const responseBundle = {
        resourceType: 'Bundle',
        type: 'transaction-response',
        entry: Array.from({ length: entryCount }, () => ({
          response: { status: '201 Created' },
        })),
      };
      res.writeHead(200, { 'Content-Type': 'application/fhir+json' });
      res.end(JSON.stringify(responseBundle));
    } catch (err) {
      console.error('[ERROR] Could not parse bundle:', err.message);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    }
  });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/fhir/metadata') {
    return handleMetadata(res);
  }

  if (req.method === 'POST' && req.url === '/fhir') {
    console.log('[POST] /fhir — bundle received');
    return handleBundlePost(req, res);
  }

  if (req.method === 'GET' && (req.url === '/' || req.url === '')) {
    return handleWebUI(res);
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log('');
  console.log('  InsightMD Test FHIR Server');
  console.log('  ─────────────────────────────────────────');
  console.log(`  FHIR endpoint : http://localhost:${PORT}/fhir`);
  console.log(`  Web UI        : http://localhost:${PORT}/`);
  console.log(`  Metadata      : http://localhost:${PORT}/fhir/metadata`);
  console.log('  ─────────────────────────────────────────');
  console.log('  Configure the app FHIR Base URL to:');
  console.log(`  http://localhost:${PORT}/fhir`);
  console.log('');
  console.log('  Waiting for exports...');
  console.log('');
});
