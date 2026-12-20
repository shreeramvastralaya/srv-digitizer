const DEFAULT_PARTIES = [
  { id: 'P001', name: 'पाटन दुकान (दिलीप)', type: 'BRANCH' },
  { id: 'P002', name: 'गगन रेडीमेड सिवनी', type: 'SUP' },
  { id: 'P003', name: 'साहू जी खवासा', type: 'SUP' },
  { id: 'P004', name: 'सीताराम', type: 'SUP' },
  { id: 'P005', name: 'नीरज गारमेंट्स छिंदवाड़ा', type: 'SUP' },
  { id: 'P006', name: 'जिनी एंड मिनी नागपुर', type: 'SUP' },
  { id: 'P007', name: 'दीप एजेंसी (पाटन)', type: 'SUP' },
  { id: 'P008', name: 'अतुल प्लास्टिक', type: 'SUP' },
  { id: 'P009', name: 'इमरान मिस्त्री', type: 'WRK' },
  { id: 'P010', name: 'हरि प्रसाद एंड सन्स', type: 'SUP' },
  { id: 'P011', name: 'हार्दिक गारमेंट', type: 'SUP' },
  { id: 'W001', name: 'नामदेव (स्टाफ़)', type: 'WRK' },
  { id: 'C001', name: 'नामदेव सेंद्रे', type: 'CUST' },
  { id: 'W002', name: 'कोमल (स्टाफ़)', type: 'WRK' },
  { id: 'W003', name: 'मुस्कान (स्टाफ़)', type: 'WRK' },
  { id: 'W004', name: 'लक्ष्मी (स्टाफ़)', type: 'WRK' },
  { id: 'P015', name: 'सुधा ट्रेडर्स', type: 'SUP' }
];

let currentPage = 'home';
let currentModule = 'silak';
let ledgerMode = 'single';
let rows = [];
let base64File = null;
let fileMime = null;
let parties = JSON.parse(localStorage.getItem('srv_parties') || 'null') || DEFAULT_PARTIES;
let recognition = null;
let activeMicBtn = null;

const MODULE_META = {
  silak:    { title: 'डेली सिलक पन्ना (Daily Cashbook)', desc: 'बाएँ = आवक, दाएँ = जावक, Absent/Half-Day और PDC चेक' },
  ledger:   { title: 'पार्टी एवं चिल्लर लेजर', desc: 'सिंगल पार्टी ओपनिंग बैलेंस या मल्टी-कस्टमर चिल्लर ग्रिड' },
  purchase: { title: 'परचेज बिल (Wholesale Invoice)', desc: 'सप्लायर, बिल डेट, आइटम, Qty, रेट एवं GST' },
  bank:     { title: 'बैंक पासबुक / स्टेटमेंट', desc: 'तारीख़, UTR/Cheque, Withdrawal (DR), Deposit (CR)' },
  upi:      { title: 'PhonePe / UPI स्टेटमेंट', desc: 'Sender/Receiver, Transaction ID और प्राप्त/भुगतान' },
  notes:    { title: 'चेक एवं कच्ची पर्ची', desc: 'Post-Dated Cheque (PDC) और कच्चे उधार नोट्स' }
};

const SYSTEM_RULES = `
You are an expert Indian Marwari bahi-khata digitizer for Shri Ram Vastralaya (Kurai, Seoni, MP).
Handwriting rules:
- Devanagari numerals: १(1), २(2), ३(3), ४(4), ५(5), ६(6), ७(7), ८(8), ९(9), ०(0).
- Common confusions: १≈9, ४≈8/X, ५≈y/x, ७≈6.
- Double underline (===) closes a multi-line entry into ONE record.
- Attendance: Absent, Half Day, 2 coolie, mistri.
Return ONLY a valid JSON array (no markdown fences) with keys:
date (YYYY-MM-DD), side ("AAVAK"|"JAAVAK"|"CR"|"DR"|"OPENING"|"PURCHASE"|"ATTENDANCE"), party (string), mode ("CASH"|"UPI"|"BANK"|"CHEQUE"|"CREDIT"|"ABSENT"|"HALF_DAY"|"NOTE"), amount (number), notes (string).
`;

function init() {
  document.getElementById('entryDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('apiKeyInput').value = localStorage.getItem('srv_api_key') || '';
  document.getElementById('bridgeUrlInput').value = localStorage.getItem('srv_bridge_url') || 'http://192.168.1.100:8765';
  updateCounts();
  renderTable();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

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

function setStatus(msg) { document.getElementById('statusText').innerHTML = msg; }
function updateCounts() {
  document.getElementById('statParties').textContent = parties.length;
  document.getElementById('statRows').textContent = rows.length;
  document.getElementById('partyCountStatus').textContent = `Parties: ${parties.length}`;
}

function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  fileMime = file.type;
  const reader = new FileReader();
  reader.onload = () => {
    base64File = reader.result.split(',')[1];
    if (file.type.startsWith('image/')) {
      const img = document.getElementById('imgPreview');
      img.src = reader.result;
      img.style.display = 'block';
    }
    setStatus(`Loaded: ${file.name}`);
  };
  reader.readAsDataURL(file);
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
  if (currentModule === 'ledger' && ledgerMode === 'single') return SYSTEM_RULES + `\nMODULE: SINGLE PARTY LEDGER. One party per page. Extract Opening Balance (OPENING) and CR/DR history.`;
  if (currentModule === 'ledger' && ledgerMode === 'chillar') return SYSTEM_RULES + `\nMODULE: CHILLAR KHATA GRID. Do NOT treat Left/Right as Aavak/Jaavak! Every small box is a DIFFERENT customer's opening balance.`;
  if (currentModule === 'purchase') return SYSTEM_RULES + `\nMODULE: PURCHASE BILL. Extract supplier, invoice no, date, items (Qty, Rate, GST) in notes.`;
  if (currentModule === 'bank') return SYSTEM_RULES + `\nMODULE: BANK STATEMENT. Extract Date, UTR/Cheque, DR (Withdrawal), CR (Deposit).`;
  if (currentModule === 'upi') return SYSTEM_RULES + `\nMODULE: PHONEPE/UPI. Extract party, Txn ID, CR/DR, mode="UPI".`;
  return SYSTEM_RULES + `\nMODULE: CHEQUE / KACCHI PARCHI. Extract party, chequeNo, chequeDate, items, amount.`;
}

async function getAvailableFlashModels(key) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    const data = await res.json();
    if (!data.models) return ['gemini-3.8-flash', 'gemini-2.5-flash'];
    const supported = data.models
      .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => m.name.replace('models/', ''));
    const flash = supported.filter(name => name.includes('flash'));
    const others = supported.filter(name => !name.includes('flash'));
    return [...flash, ...others].slice(0, 5);
  } catch {
    return ['gemini-3.8-flash', 'gemini-2.5-flash'];
  }
}

async function callGemini(parts) {
  const key = localStorage.getItem('srv_api_key');
  if (!key) { openPage('settings'); throw new Error('कृपया पहले Settings में Gemini API Key डालें।'); }

  const models = await getAvailableFlashModels(key);
  let lastError = 'Unknown error';

  for (const model of models) {
    setStatus(`Extracting with ${model}...`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }] }),
        signal: controller.signal
      });
      clearTimeout(timer);
      const data = await res.json();
      if (data.error) {
        lastError = `${model}: ${data.error.message}`;
        continue;
      }
      const raw = data.candidates[0].content.parts[0].text.trim()
        .replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      return JSON.parse(raw);
    } catch (e) {
      clearTimeout(timer);
      lastError = e.name === 'AbortError' ? `${model}: Timeout (30s)` : `${model}: ${e.message}`;
    }
  }
  throw new Error(lastError);
}

async function runDigitize() {
  const hint = document.getElementById('voiceText').value.trim();
  const date = document.getElementById('entryDate').value;
  if (!base64File && !hint) { alert('कृपया फ़ोटो अपलोड करें या Voice Input में बोलें।'); return; }
  setStatus('Extracting with Gemini AI...');
  try {
    const known = parties.map(p => `${p.name} [${p.id}]`).join(', ');
    const parts = [{ text: `${getPrompt()}\nDate: ${date}\nKnown Parties: ${known}\nInput: ${hint || 'None'}` }];
    if (base64File) parts.push({ inline_data: { mime_type: fileMime, data: base64File } });
    rows = await callGemini(parts);
    renderTable();
    setStatus(`Extracted ${rows.length} rows.`);
  } catch (e) { setStatus(`Error: ${e.message}`); }
}

async function applyVoiceEdit() {
  const cmd = document.getElementById('voiceEditText').value.trim();
  if (!cmd) return;
  setStatus('Applying voice correction...');
  try {
    const updated = await callGemini([{ text: `Update this JSON array per user command. Return ONLY JSON array.\nData: ${JSON.stringify(rows)}\nCommand: ${cmd}` }]);
    rows = updated;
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

function renderTable() {
  updateCounts();
  const tb = document.getElementById('tableBody');
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:20px;">कोई एंट्री नहीं है।</td></tr>`;
    return;
  }
  tb.innerHTML = rows.map((r, i) => {
    const m = matchParty(r.party);
    let badge = m.status === 'ok'
      ? `<span class="badge badge-ok">✓ ${m.matches[0].id}</span>`
      : m.status === 'warn'
      ? `<select style="background:#FFF4CE;color:#7A5400;border:none;width:auto;" onchange="rows[${i}].party=this.value;renderTable();">
          <option value="">Check Name ▾</option>
          ${m.matches.map(p => `<option value="${p.name}">${p.name}</option>`).join('')}
        </select>`
      : `<button class="badge badge-new" onclick="createParty(${i})">+ Create New</button>`;
    return `<tr>
      <td>${i+1}</td>
      <td><input value="${r.date||''}" onchange="rows[${i}].date=this.value" style="width:94px;"></td>
      <td><select onchange="rows[${i}].side=this.value">${['AAVAK','JAAVAK','CR','DR','OPENING','PURCHASE','ATTENDANCE'].map(s=>`<option ${r.side===s?'selected':''}>${s}</option>`).join('')}</select></td>
      <td><input value="${(r.party||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].party=this.value;renderTable();"></td>
      <td>${badge}</td>
      <td><select onchange="rows[${i}].mode=this.value">${['CASH','UPI','BANK','CHEQUE','CREDIT','ABSENT','HALF_DAY','NOTE'].map(md=>`<option ${r.mode===md?'selected':''}>${md}</option>`).join('')}</select></td>
      <td><input type="number" value="${r.amount||0}" onchange="rows[${i}].amount=Number(this.value)" style="width:85px;"></td>
      <td><input value="${(r.notes||'').replace(/"/g,'&quot;')}" onchange="rows[${i}].notes=this.value"></td>
      <td><button class="btn-danger btn-sm" onclick="rows.splice(${i},1);renderTable();">✕</button></td>
    </tr>`;
  }).join('');
}

function createParty(i) {
  const name = (rows[i].party || '').trim();
  if (!name) return;
  const id = 'N' + String(parties.length + 1).padStart(3, '0');
  parties.push({ id, name, type: 'CUST' });
  localStorage.setItem('srv_parties', JSON.stringify(parties));
  renderTable();
  setStatus(`Added party: ${name} (${id})`);
}

function addEmptyRow() {
  rows.push({ date: document.getElementById('entryDate').value, side: 'JAAVAK', party: '', mode: 'CASH', amount: 0, notes: '' });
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
  const payload = { source: 'SRV_DIGITIZER', module: currentModule, ledgerMode, syncId: 'SYNC_' + Date.now(), entries: rows };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  a.download = `srv-${currentModule}-${document.getElementById('entryDate').value}.json`;
  a.click();
}

function saveSettings() {
  localStorage.setItem('srv_api_key', document.getElementById('apiKeyInput').value.trim());
  localStorage.setItem('srv_bridge_url', document.getElementById('bridgeUrlInput').value.trim());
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
      body: JSON.stringify({ source: 'SRV_DIGITIZER', module: currentModule, syncId: 'SYNC_' + Date.now(), entries: rows })
    });
    if (!res.ok) throw new Error();
    setStatus(`Pushed ${rows.length} entries to SRV Khata.`);
  } catch {
    setStatus('Bridge offline — downloading JSON backup.');
    downloadJSON();
  }
}

window.addEventListener('DOMContentLoaded', init);
