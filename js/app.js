const DEFAULT_PARTIES = [
  { id: 'P001', name: 'पाटन दुकान (दिलीप)', type: 'BRANCH', mobile: '' },
  { id: 'P002', name: 'गगन रेडीमेड सिवनी', type: 'SUP', mobile: '' },
  { id: 'P003', name: 'साहू जी खवासा', type: 'SUP', mobile: '' },
  { id: 'P004', name: 'सीताराम', type: 'SUP', mobile: '' },
  { id: 'P005', name: 'नीरज गारमेंट्स छिंदवाड़ा', type: 'SUP', mobile: '' },
  { id: 'P006', name: 'जिनी एंड मिनी नागपुर', type: 'SUP', mobile: '' },
  { id: 'P007', name: 'दीप एजेंसी (पाटन)', type: 'SUP', mobile: '' },
  { id: 'P008', name: 'अतुल प्लास्टिक', type: 'SUP', mobile: '' },
  { id: 'P009', name: 'इमरान मिस्त्री', type: 'WRK', mobile: '' },
  { id: 'P010', name: 'हरि प्रसाद एंड सन्स', type: 'SUP', mobile: '' },
  { id: 'P011', name: 'हार्दिक गारमेंट', type: 'SUP', mobile: '' },
  { id: 'W001', name: 'नामदेव (स्टाफ़)', type: 'WRK', mobile: '' },
  { id: 'C001', name: 'नामदेव सेंद्रे', type: 'CUST', mobile: '' },
  { id: 'W002', name: 'कोमल (स्टाफ़)', type: 'WRK', mobile: '' },
  { id: 'W003', name: 'मुस्कान (स्टाफ़)', type: 'WRK', mobile: '' },
  { id: 'W004', name: 'लक्ष्मी (स्टाफ़)', type: 'WRK', mobile: '' },
  { id: 'P015', name: 'सुधा ट्रेडर्स', type: 'SUP', mobile: '' }
];

let currentPage = 'home';
let currentModule = 'silak';
let ledgerMode = 'single';
let viewMode = window.innerWidth <= 768 ? 'card' : 'table';
let rows = [];
let base64File = null;
let fileMime = null;
let parties = JSON.parse(localStorage.getItem('srv_parties') || 'null') || DEFAULT_PARTIES;
let recognition = null;
let activeMicBtn = null;
let activeContactRowIndex = null;

const MODULE_META = {
  silak:    { title: 'डेली सिलक पन्ना (Daily Cashbook)', desc: 'बाएँ = आवक, दाएँ = जावक, Absent/Half-Day और PDC चेक' },
  ledger:   { title: 'पार्टी एवं चिल्लर लेजर', desc: 'सिंगल पार्टी ओपनिंग बैलेंस या मल्टी-कस्टमर चिल्लर ग्रिड' },
  purchase: { title: 'परचेज बिल (Wholesale Invoice)', desc: 'सप्लायर, बिल डेट, आइटम, Qty, रेट एवं GST' },
  bank:     { title: 'बैंक पासबुक / स्टेटमेंट', desc: 'तारीख़, UTR/Cheque, Withdrawal (DR), Deposit (CR)' },
  upi:      { title: 'PhonePe / UPI स्टेटमेंट', desc: 'Sender/Receiver, Transaction ID और प्राप्त/भुगतान' },
  notes:    { title: 'चेक एवं कच्ची पर्ची', desc: 'Post-Dated Cheque (PDC) और कच्चे उधार नोट्स' }
};

const SYSTEM_RULES = `
You are a fast Indian Marwari bahi-khata digitizer for Shri Ram Vastralaya (Kurai, Seoni, MP).
Handwriting rules:
- Devanagari numerals: १(1), २(2), ३(3), ४(4), ५(5), ६(6), ७(7), ८(8), ९(9), ०(0).
- Common confusions: १≈9, ४≈8/X, ५≈y/x, ७≈6.
- Double underline (===) closes a multi-line entry into ONE record.
- Extract mobile number if written near the name.
Return ONLY a valid JSON array (no markdown fences) with keys:
date (YYYY-MM-DD), side ("AAVAK"|"JAAVAK"|"CR"|"DR"|"OPENING"|"PURCHASE"|"ATTENDANCE"), party (string), mobile (string), mode ("CASH"|"UPI"|"BANK"|"CHEQUE"|"CREDIT"|"ABSENT"|"HALF_DAY"|"NOTE"), amount (number), notes (string).
`;

function init() {
  document.getElementById('entryDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('apiKeyInput').value = localStorage.getItem('srv_api_key') || '';
  document.getElementById('bridgeUrlInput').value = localStorage.getItem('srv_bridge_url') || 'http://192.168.1.100:8765';
  injectModals();
  updateCounts();
  renderTable();
}

function injectModals() {
  if (!document.getElementById('contactModal')) {
    const modal = document.createElement('div');
    modal.id = 'contactModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-title"><span>👤 Create Contact / Ledger</span><button class="btn-sm" onclick="closeContactModal()">✕</button></div>
        <div style="margin-bottom:8px;"><label class="field-lbl">Party / Customer Name</label><input id="cmName" placeholder="नाम लिखें"></div>
        <div style="margin-bottom:8px;"><label class="field-lbl">Mobile Number</label><input id="cmMobile" type="tel" placeholder="10-digit mobile"></div>
        <div style="margin-bottom:12px;"><label class="field-lbl">Type / Category</label>
          <select id="cmType">
            <option value="CUST">Customer (ग्राहक)</option>
            <option value="SUP">Supplier (व्यापारी)</option>
            <option value="WRK">Staff / Worker (स्टाफ़/मिस्त्री)</option>
            <option value="BRANCH">Branch (दुकान)</option>
          </select>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button onclick="closeContactModal()">Cancel</button>
          <button class="btn-success" onclick="saveNewContact()">Save Contact</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  if (!document.getElementById('previewModal')) {
    const pv = document.createElement('div');
    pv.id = 'previewModal';
    pv.className = 'preview-overlay';
    pv.innerHTML = `
      <div class="preview-toolbar">
        <strong>👁️ Report Preview</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm" onclick="closePreview()">✏️ Edit / Cancel</button>
          <button class="btn-sm btn-success" onclick="printPDF()">🖨️ Print / PDF</button>
          <button class="btn-sm" onclick="downloadTXT()">📝 Text (.txt)</button>
          <button class="btn-sm" onclick="downloadCSV()">📊 CSV</button>
          <button class="btn-sm" onclick="downloadJSON()">💾 JSON</button>
        </div>
      </div>
      <div class="preview-paper" id="previewPaper"></div>`;
    document.body.appendChild(pv);
  }
}

function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }

function openPage(page) {
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === page));
  document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active'));
  document.getElementById('sidebar').classList.remove('open');

  if (['silak','ledger','purchase','bank','upi','notes'].includes(page)) {
    currentModule = page;
    document.getElementById('page-workspace').classList.add('active');
    document.getElementById('modTitle').textContent = MODULE_META[page].title;
    document.getElementById('modDesc').textContent = MODULE_META[page].desc;
    document.getElementById('ledgerModeBar').style.display = page === 'ledger' ? 'flex' : 'none';
  } else {
    document.getElementById('page-' + page).classList.add('active');
  }
  setStatus(`Ready — ${page.toUpperCase()}`);
}

function setLedgerMode(mode) {
  ledgerMode = mode;
  document.getElementById('btnSingle').classList.toggle('btn-primary', mode === 'single');
  document.getElementById('btnChillar').classList.toggle('btn-primary', mode === 'chillar');
}

function setViewMode(mode) { viewMode = mode; renderTable(); }
function setStatus(msg) { document.getElementById('statusText').innerHTML = msg; }
function updateCounts() {
  document.getElementById('statParties').textContent = parties.length;
  document.getElementById('statRows').textContent = rows.length;
  document.getElementById('partyCountStatus').textContent = `Parties: ${parties.length}`;
}

function compressImage(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      const r = new FileReader();
      r.onload = () => resolve({ data: r.result.split(',')[1], mime: file.type, preview: null });
      r.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 1200;
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
        else { w = Math.round((w * maxDim) / h); h = maxDim; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      URL.revokeObjectURL(url);
      resolve({ data: dataUrl.split(',')[1], mime: 'image/jpeg', preview: dataUrl });
    };
    img.src = url;
  });
}

async function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  setStatus('Optimizing image...');
  const compressed = await compressImage(file);
  base64File = compressed.data;
  fileMime = compressed.mime;
  if (compressed.preview) {
    const imgEl = document.getElementById('imgPreview');
    imgEl.src = compressed.preview;
    imgEl.style.display = 'block';
  }
  setStatus(`Ready: ${file.name}`);
}

function toggleMic(targetId, btnId) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert('Speech-to-Text उपलब्ध नहीं है।'); return; }
  if (recognition && activeMicBtn === btnId) { recognition.stop(); return; }
  if (recognition) recognition.stop();
  recognition = new SR();
  recognition.lang = 'hi-IN';
  recognition.continuous = true;
  activeMicBtn = btnId;
  document.getElementById(btnId).classList.add('mic-active');
  recognition.onresult = (ev) => {
    let txt = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) txt += ev.results[i][0].transcript + ' ';
    const el = document.getElementById(targetId);
    el.value = (el.value + ' ' + txt).trim();
  };
  recognition.onend = () => {
    document.getElementById(btnId).classList.remove('mic-active');
    activeMicBtn = null;
  };
  recognition.start();
}

function getPrompt() {
  if (currentModule === 'silak') return SYSTEM_RULES + `\nMODULE: DAILY SILAK. Left = AAVAK, Right = JAAVAK.`;
  if (currentModule === 'ledger' && ledgerMode === 'single') return SYSTEM_RULES + `\nMODULE: SINGLE PARTY LEDGER. Extract Opening Balance (OPENING) and CR/DR history.`;
  if (currentModule === 'ledger' && ledgerMode === 'chillar') return SYSTEM_RULES + `\nMODULE: CHILLAR KHATA GRID. Every small box is a DIFFERENT customer's opening balance.`;
  if (currentModule === 'purchase') return SYSTEM_RULES + `\nMODULE: PURCHASE BILL. Extract supplier, invoice no, date, items (Qty, Rate, GST) in notes.`;
  if (currentModule === 'bank') return SYSTEM_RULES + `\nMODULE: BANK STATEMENT. Extract Date, UTR/Cheque, DR, CR.`;
  if (currentModule === 'upi') return SYSTEM_RULES + `\nMODULE: PHONEPE/UPI. Extract party, Txn ID, CR/DR, mode="UPI".`;
  return SYSTEM_RULES + `\nMODULE: CHEQUE / KACCHI PARCHI. Extract party, mobile, chequeNo, chequeDate, items, amount.`;
}

async function getFastModels(key) {
  const cached = localStorage.getItem('srv_working_model');
  if (cached) return [cached, 'gemini-2.5-flash', 'gemini-3.8-flash'].filter((v, i, a) => a.indexOf(v) === i);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    const data = await res.json();
    const supported = (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace('models/', ''));
    const flash = supported.filter(n => n.includes('flash'));
    return flash.length ? flash.slice(0, 4) : ['gemini-2.5-flash', 'gemini-3.8-flash'];
  } catch {
    return ['gemini-2.5-flash', 'gemini-3.8-flash'];
  }
}

async function callGemini(parts) {
  const key = localStorage.getItem('srv_api_key');
  if (!key) { openPage('settings'); throw new Error('कृपया पहले Settings में Gemini API Key डालें।'); }

  const models = await getFastModels(key);
  let lastError = 'Unknown error';

  for (const model of models) {
    setStatus(`Extracting with ${model}...`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }] }),
        signal: controller.signal
      });
      clearTimeout(timer);
      const data = await res.json();
      if (data.error) { lastError = `${model}: ${data.error.message}`; continue; }
      localStorage.setItem('srv_working_model', model);
      const raw = data.candidates[0].content.parts[0].text.trim()
        .replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      return JSON.parse(raw);
    } catch (e) {
      clearTimeout(timer);
      lastError = e.name === 'AbortError' ? `${model}: Timeout` : `${model}: ${e.message}`;
    }
  }
  localStorage.removeItem('srv_working_model');
  throw new Error(lastError);
}

async function runDigitize() {
  const hint = document.getElementById('voiceText').value.trim();
  const date = document.getElementById('entryDate').value;
  if (!base64File && !hint) { alert('कृपया फ़ोटो अपलोड करें या Voice Input में बोलें।'); return; }
  const t0 = Date.now();
  try {
    const known = parties.map(p => `${p.name}[${p.id}${p.mobile ? ',' + p.mobile : ''}]`).join(', ');
    const parts = [{ text: `${getPrompt()}\nDate: ${date}\nKnown Parties: ${known}\nInput: ${hint || 'None'}` }];
    if (base64File) parts.push({ inline_data: { mime_type: fileMime, data: base64File } });
    rows = await callGemini(parts);
    renderTable();
    setStatus(`Done! ${rows.length} rows in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (e) { setStatus(`Error: ${e.message}`); }
}

async function applyVoiceEdit() {
  const cmd = document.getElementById('voiceEditText').value.trim();
  if (!cmd) return;
  try {
    rows = await callGemini([{ text: `Update this JSON array per user command. Return ONLY JSON array.\nData: ${JSON.stringify(rows)}\nCommand: ${cmd}` }]);
    document.getElementById('voiceEditText').value = '';
    renderTable();
    setStatus('Table updated via Voice Edit.');
  } catch (e) { setStatus(`Voice Edit Error: ${e.message}`); }
}

function matchParty(name) {
  if (!name) return { status: 'new', matches: [] };
  const c = name.toLowerCase().trim();
  const exact = parties.find(p => p.name.toLowerCase() === c);
  if (exact) return { status: 'ok', matches: [exact] };
  const partial = parties.filter(p => p.name.toLowerCase().includes(c) || c.includes(p.name.toLowerCase().split(' ')[0]));
  return partial.length ? { status: 'warn', matches: partial } : { status: 'new', matches: [] };
}

function getBadgeHtml(r, i) {
  const m = matchParty(r.party);
  if (m.status === 'ok') {
    if (!r.mobile && m.matches[0].mobile) r.mobile = m.matches[0].mobile;
    return `<span class="badge badge-ok">✓ ${m.matches[0].id}</span>`;
  }
  if (m.status === 'warn') {
    return `<select style="background:#FFF4CE;color:#7A5400;border:none;width:auto;padding:3px 6px;font-size:12px;" onchange="if(this.value==='__NEW__'){openContactModal(${i});}else{rows[${i}].party=this.value;renderTable();}">
      <option value="">Check Name ▾</option>
      ${m.matches.map(p => `<option value="${p.name}">${p.name}</option>`).join('')}
      <option value="__NEW__">+ Create Contact...</option>
    </select>`;
  }
  return `<button class="badge badge-new" onclick="openContactModal(${i})">+ Create Contact</button>`;
}

function openContactModal(i) {
  activeContactRowIndex = i;
  const r = rows[i] || {};
  document.getElementById('cmName').value = r.party || '';
  document.getElementById('cmMobile').value = r.mobile || '';
  document.getElementById('contactModal').classList.add('open');
}

function closeContactModal() { document.getElementById('contactModal').classList.remove('open'); }

function saveNewContact() {
  const name = document.getElementById('cmName').value.trim();
  const mobile = document.getElementById('cmMobile').value.trim();
  const type = document.getElementById('cmType').value;
  if (!name) { alert('कृपया नाम लिखें।'); return; }
  const id = type[0] + String(parties.length + 1).padStart(3, '0');
  parties.push({ id, name, type, mobile });
  localStorage.setItem('srv_parties', JSON.stringify(parties));
  if (activeContactRowIndex !== null && rows[activeContactRowIndex]) {
    rows[activeContactRowIndex].party = name;
    rows[activeContactRowIndex].mobile = mobile;
  }
  closeContactModal();
  renderTable();
  setStatus(`Saved Contact: ${name} (${id})${mobile ? ' · ' + mobile : ''}`);
}

function openPreview() {
  if (!rows.length) { alert('प्रीव्यू देखने के लिए पहले एंट्री निकालें।'); return; }
  const dt = document.getElementById('entryDate').value;
  let totalIn = 0, totalOut = 0;
  rows.forEach(r => {
    const amt = Number(r.amount) || 0;
    if (['AAVAK', 'CR', 'OPENING'].includes(r.side)) totalIn += amt;
    else totalOut += amt;
  });
  const html = `
    <div class="pv-header">
      <h2>श्री राम वस्त्रालय (Shri Ram Vastralaya)</h2>
      <p>बस स्टैंड, कुरई, ज़िला सिवनी (म.प्र.) · मो. 7000345744</p>
      <p style="margin-top:4px;font-weight:700;color:#111;">${MODULE_META[currentModule].title} | दिनांक: ${dt}</p>
    </div>
    <table class="pv-table">
      <thead><tr><th>#</th><th>तारीख़</th><th>पक्ष</th><th>पार्टी / ग्राहक</th><th>मोबाइल</th><th>माध्यम</th><th>राशि (₹)</th><th>नोट</th></tr></thead>
      <tbody>
        ${rows.map((r, i) => `<tr>
          <td>${i + 1}</td><td>${r.date || ''}</td><td>${r.side || ''}</td>
          <td>${r.party || ''}</td><td>${r.mobile || '-'}</td><td>${r.mode || ''}</td>
          <td style="text-align:right;font-weight:700;">₹${Number(r.amount || 0).toLocaleString('en-IN')}</td>
          <td>${r.notes || ''}</td>
        </tr>`).join('')}
      </tbody>
    </table>
    <div class="pv-summary">
      <span>कुल एंट्री: ${rows.length}</span>
      <span style="color:#107C10;">कुल आवक / CR: ₹${totalIn.toLocaleString('en-IN')}</span>
      <span style="color:#C50F1F;">कुल जावक / DR: ₹${totalOut.toLocaleString('en-IN')}</span>
      <span style="color:#103F79;">अंतर (Balance): ₹${(totalIn - totalOut).toLocaleString('en-IN')}</span>
    </div>`;
  document.getElementById('previewPaper').innerHTML = html;
  document.getElementById('previewModal').classList.add('open');
}

function closePreview() { document.getElementById('previewModal').classList.remove('open'); }
function printPDF() { window.print(); }

function downloadTXT() {
  if (!rows.length) { alert('एक्सपोर्ट करने के लिए कोई एंट्री नहीं है।'); return; }
  const dt = document.getElementById('entryDate').value;
  let totalIn = 0, totalOut = 0;
  let txt = `========================================\n`;
  txt += `   श्री राम वस्त्रालय (Shri Ram Vastralaya)\n`;
  txt += `   ${MODULE_META[currentModule].title}\n`;
  txt += `   दिनांक: ${dt}\n`;
  txt += `========================================\n\n`;
  rows.forEach((r, i) => {
    const amt = Number(r.amount) || 0;
    if (['AAVAK', 'CR', 'OPENING'].includes(r.side)) totalIn += amt; else totalOut += amt;
    txt += `${i + 1}. [${r.side}] ${r.party || '-'} ${r.mobile ? '(' + r.mobile + ')' : ''}\n`;
    txt += `   राशि: ₹${amt} | माध्यम: ${r.mode} | तारीख़: ${r.date}\n`;
    if (r.notes) txt += `   नोट: ${r.notes}\n`;
    txt += `----------------------------------------\n`;
  });
  txt += `\nकुल आवक/CR : ₹${totalIn}\n`;
  txt += `कुल जावक/DR : ₹${totalOut}\n`;
  txt += `अंतर (Net)   : ₹${totalIn - totalOut}\n`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
  a.download = `srv-${currentModule}-${dt}.txt`;
  a.click();
}

function renderTable() {
  updateCounts();
  const tb = document.getElementById('tableBody');
  const wrap = tb.closest('.table-wrap');
  const card = wrap.closest('.card');

  if (!document.getElementById('viewSwitchBar')) {
    const bar = document.createElement('div');
    bar.id = 'viewSwitchBar';
    bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;';
    bar.innerHTML = `
      <button class="btn-sm" id="btnViewCard" onclick="setViewMode('card')">🃏 Card View</button>
      <button class="btn-sm" id="btnViewTable" onclick="setViewMode('table')">📊 Table View</button>
      <button class="btn-sm btn-primary" onclick="openPreview()">👁️ Preview / PDF</button>
      <button class="btn-sm" onclick="downloadTXT()">📝 Text (.txt)</button>
      <button class="btn-sm btn-success" onclick="downloadCSV()">⬇ CSV (Excel)</button>
      <button class="btn-sm" onclick="downloadJSON()">⬇ JSON</button>`;
    card.insertBefore(bar, wrap);
  }
  document.getElementById('btnViewCard').classList.toggle('btn-primary', viewMode === 'card');
  document.getElementById('btnViewTable').classList.toggle('btn-primary', viewMode === 'table');

  let cardBox = document.getElementById('cardViewBox');
  if (!cardBox) {
    cardBox = document.createElement('div');
    cardBox.id = 'cardViewBox';
    card.appendChild(cardBox);
  }

  if (!rows.length) {
    wrap.style.display = 'none';
    cardBox.style.display = 'block';
    cardBox.innerHTML = `<div style="text-align:center;color:var(--muted);padding:18px;">कोई एंट्री नहीं है। फ़ोटो या Voice Input से Extract करें।</div>`;
    return;
  }

  if (viewMode === 'card') {
    wrap.style.display = 'none';
    cardBox.style.display = 'block';
    cardBox.innerHTML = rows.map((r, i) => `
      <div class="entry-card">
        <div class="entry-card-head">
          <strong>#${i + 1} · ₹${r.amount || 0}</strong>
          <div style="display:flex;gap:6px;align-items:center;">
            ${getBadgeHtml(r, i)}
            <button class="btn-danger btn-sm" onclick="rows.splice(${i},1);renderTable();">✕</button>
          </div>
        </div>
        <div class="entry-grid">
          <div class="entry-grid-full"><label class="field-lbl">Party / Customer Name</label>
            <input value="${(r.party||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].party=this.value;renderTable();">
          </div>
          <div><label class="field-lbl">Mobile No.</label>
            <input type="tel" value="${r.mobile||''}" placeholder="मोबाइल" onchange="rows[${i}].mobile=this.value">
          </div>
          <div><label class="field-lbl">Amount (₹)</label>
            <input type="number" value="${r.amount||0}" onchange="rows[${i}].amount=Number(this.value)">
          </div>
          <div><label class="field-lbl">Date</label>
            <input value="${r.date||''}" onchange="rows[${i}].date=this.value">
          </div>
          <div><label class="field-lbl">Side</label>
            <select onchange="rows[${i}].side=this.value">${['AAVAK','JAAVAK','CR','DR','OPENING','PURCHASE','ATTENDANCE'].map(s=>`<option ${r.side===s?'selected':''}>${s}</option>`).join('')}</select>
          </div>
          <div><label class="field-lbl">Mode</label>
            <select onchange="rows[${i}].mode=this.value">${['CASH','UPI','BANK','CHEQUE','CREDIT','ABSENT','HALF_DAY','NOTE'].map(md=>`<option ${r.mode===md?'selected':''}>${md}</option>`).join('')}</select>
          </div>
          <div><label class="field-lbl">Notes</label>
            <input value="${(r.notes||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].notes=this.value">
          </div>
        </div>
      </div>`).join('');
  } else {
    cardBox.style.display = 'none';
    wrap.style.display = 'block';
    tb.innerHTML = rows.map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><input value="${r.date||''}" onchange="rows[${i}].date=this.value" style="width:94px;"></td>
        <td><select onchange="rows[${i}].side=this.value">${['AAVAK','JAAVAK','CR','DR','OPENING','PURCHASE','ATTENDANCE'].map(s=>`<option ${r.side===s?'selected':''}>${s}</option>`).join('')}</select></td>
        <td><input value="${(r.party||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].party=this.value;renderTable();"></td>
        <td>${getBadgeHtml(r, i)}</td>
        <td><input type="tel" value="${r.mobile||''}" placeholder="मोबाइल" onchange="rows[${i}].mobile=this.value" style="width:105px;"></td>
        <td><select onchange="rows[${i}].mode=this.value">${['CASH','UPI','BANK','CHEQUE','CREDIT','ABSENT','HALF_DAY','NOTE'].map(md=>`<option ${r.mode===md?'selected':''}>${md}</option>`).join('')}</select></td>
        <td><input type="number" value="${r.amount||0}" onchange="rows[${i}].amount=Number(this.value)" style="width:85px;"></td>
        <td><input value="${(r.notes||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].notes=this.value"></td>
        <td><button class="btn-danger btn-sm" onclick="rows.splice(${i},1);renderTable();">✕</button></td>
      </tr>`).join('');
  }
}

function addEmptyRow() {
  rows.push({ date: document.getElementById('entryDate').value, side: 'JAAVAK', party: '', mobile: '', mode: 'CASH', amount: 0, notes: '' });
  renderTable();
}

function clearWorkspace() {
  rows = []; base64File = null;
  document.getElementById('voiceText').value = '';
  document.getElementById('imgPreview').style.display = 'none';
  renderTable();
  setStatus('Workspace cleared.');
}

function downloadJSON() {
  const payload = { source: 'SRV_DIGITIZER', module: currentModule, ledgerMode, syncId: 'SYNC_' + Date.now(), entries: rows, contacts: parties };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  a.download = `srv-${currentModule}-${document.getElementById('entryDate').value}.json`;
  a.click();
}

function downloadCSV() {
  if (!rows.length) { alert('एक्सपोर्ट करने के लिए कोई एंट्री नहीं है।'); return; }
  const headers = ['Date', 'Side', 'Party', 'Mobile', 'Mode', 'Amount', 'Notes'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(','), ...rows.map(r => [r.date, r.side, r.party, r.mobile, r.mode, r.amount, r.notes].map(esc).join(','))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `srv-${currentModule}-${document.getElementById('entryDate').value}.csv`;
  a.click();
}

function saveSettings() {
  localStorage.setItem('srv_api_key', document.getElementById('apiKeyInput').value.trim());
  localStorage.setItem('srv_bridge_url', document.getElementById('bridgeUrlInput').value.trim());
  localStorage.removeItem('srv_working_model');
  setStatus('Settings saved.');
  alert('Settings saved!');
}

function loadPartyFile(e) {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      parties = Array.isArray(d) ? d : (d.parties || []);
      localStorage.setItem('srv_parties', JSON.stringify(parties));
      updateCounts(); renderTable();
      setStatus(`Loaded ${parties.length} parties.`);
    } catch { alert('Invalid JSON'); }
  };
  r.readAsText(f);
}

async function syncPartiesFromBridge() {
  const url = localStorage.getItem('srv_bridge_url') || 'http://192.168.1.100:8765';
  setStatus('Connecting to Local Bridge...');
  try {
    const res = await fetch(`${url}/api/parties`);
    const d = await res.json();
    if (Array.isArray(d)) {
      parties = d; localStorage.setItem('srv_parties', JSON.stringify(parties));
      updateCounts(); renderTable();
      setStatus(`Synced ${parties.length} parties.`);
    }
  } catch { setStatus('Bridge offline — use JSON Import in Sync/Settings.'); }
}

async function pushToKhata() {
  if (!rows.length) { alert('कोई एंट्री नहीं है।'); return; }
  const url = localStorage.getItem('srv_bridge_url') || 'http://192.168.1.100:8765';
  try {
    const res = await fetch(`${url}/api/sync-entries`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'SRV_DIGITIZER', module: currentModule, syncId: 'SYNC_' + Date.now(), entries: rows, contacts: parties })
    });
    if (!res.ok) throw new Error();
    setStatus(`Pushed ${rows.length} entries to SRV Khata.`);
  } catch {
    setStatus('Bridge offline — downloading JSON backup.');
    downloadJSON();
  }
}

window.addEventListener('DOMContentLoaded', init);
