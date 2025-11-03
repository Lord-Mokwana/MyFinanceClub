// app.js - MyFinanceClub Web App v2 (Apply page only)
// Replace SCRIPT_URL with your deployed Apps Script web app URL before deploying.
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyJxzl5Y_YZuz-9DWm3mGX56l3ifPDWOUPvJ7TFYSt3UNVzYd5izXGXQ51pz8CMpCVkaA/exec'; // <-- replace
const FRONTEND_SECRET = ''; // leave blank in production; server validates

const $ = id => document.getElementById(id);

// stages
const stages = [1,2,3,4];
let currentStage = 1;
let filesForUpload = { id: null, payslip: null, bank: null, proof: null };
let sigCanvas, sigCtx;

function setStage(n){
  currentStage = n;
  stages.forEach(s=>{
    const el = document.getElementById(`stage${s}`);
    if(!el) return;
    el.classList.toggle('hidden', s !== n);
    const stepBtn = document.querySelector(`.step[data-step="${s}"]`);
    if(stepBtn) stepBtn.classList.toggle('active', s <= n);
  });
  window.scrollTo({top:0,behavior:'smooth'});
}

function showStatus(msg, isError=false){
  const el = document.getElementById('submitStatus');
  if(!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#b91c1c' : '#0b2340';
}

// signature
function setupSignature(){
  sigCanvas = document.getElementById('sig'); if(!sigCanvas) return;
  sigCtx = sigCanvas.getContext('2d'); sigCtx.lineWidth=2; sigCtx.lineCap='round'; sigCtx.strokeStyle='#111';
  let drawing=false, last={x:0,y:0};
  function getPos(e){ const r=sigCanvas.getBoundingClientRect(); const c = e.touches ? e.touches[0] : e; return { x: c.clientX - r.left, y: c.clientY - r.top }; }
  function start(e){ drawing=true; last=getPos(e); }
  function stop(){ drawing=false; }
  function draw(e){ if(!drawing) return; const p = e.touches ? getPos(e.touches[0]) : getPos(e); sigCtx.beginPath(); sigCtx.moveTo(last.x,last.y); sigCtx.lineTo(p.x,p.y); sigCtx.stroke(); last = p; }
  sigCanvas.addEventListener('mousedown', start); sigCanvas.addEventListener('touchstart', start);
  window.addEventListener('mouseup', stop); sigCanvas.addEventListener('mousemove', draw); sigCanvas.addEventListener('touchmove', draw);
  document.getElementById('clearSig')?.addEventListener('click', ()=> sigCtx.clearRect(0,0,sigCanvas.width,sigCanvas.height));
}

// file inputs handling for stage 4
function updateFilePreview(){
  const list = document.getElementById('fileList'); if(!list) return;
  list.innerHTML = '';
  const entries = [
    {key:'id', label:'ID', file: filesForUpload.id},
    {key:'payslip', label:'Payslip', file: filesForUpload.payslip},
    {key:'bank', label:'Bank statement', file: filesForUpload.bank},
    {key:'proof', label:'Proof of residence', file: filesForUpload.proof}
  ];
  entries.forEach((e,i)=>{
    const div = document.createElement('div');
    if(e.file){
      div.textContent = `${i+1}. ${e.label}: ${e.file.name} (${(e.file.size/1024/1024).toFixed(2)} MB)`;
    } else {
      div.textContent = `${i+1}. ${e.label}: (no file)`;
    }
    list.appendChild(div);
  });
}

// convert a File to base64 object
function fileToBase64(file){
  return new Promise((res, rej)=>{
    const reader = new FileReader();
    reader.onload = ()=>{
      const parts = reader.result.split(',');
      const mimeMatch = /data:([^;]+);/.exec(parts[0]);
      res({ name: file.name, mime: mimeMatch ? mimeMatch[1] : 'application/octet-stream', data: parts[1] });
    };
    reader.onerror = err => rej(err);
    reader.readAsDataURL(file);
  });
}

// calculations Stage1 amount & late fee
function toNum(v){ return parseFloat(v || 0) || 0; }
function updateAmountAndLate(){
  const principal = toNum(document.getElementById('s1_principal')?.value);
  const amount = principal * 1.4;
  const late = amount * 0.01 * 3; // 1% per day * 3
  const amountEl = document.getElementById('calc_amount');
  const lateEl = document.getElementById('calc_lateFee');
  if(amountEl) amountEl.textContent = `R ${amount.toFixed(2)}`;
  if(lateEl) lateEl.textContent = `R ${late.toFixed(2)}`;
}

// calculations Stage2
function calculateIncomeTotal(){
  const ids = ['inc_basic','inc_allow','inc_comm','inc_interest','inc_maintenance','inc_rental','inc_pension','inc_other1','inc_other2'];
  const total = ids.reduce((s,id)=> s + toNum(document.getElementById(id)?.value), 0);
  document.getElementById('calc_income').textContent = `R ${total.toFixed(2)}`;
  return total;
}
function calculateDeductionsTotal(){
  const ids = ['ded_tax','ded_pension','ded_uif','ded_medical','ded_other'];
  const total = ids.reduce((s,id)=> s + toNum(document.getElementById(id)?.value), 0);
  document.getElementById('calc_deductions').textContent = `R ${total.toFixed(2)}`;
  return total;
}
function calculateDebtTotal(){
  const ids = ['debt_home','debt_vehicle','debt_personal','debt_cards','debt_retail','debt_insurance','debt_dstv','debt_other1','debt_other2'];
  const total = ids.reduce((s,id)=> s + toNum(document.getElementById(id)?.value), 0);
  document.getElementById('calc_debtrepay').textContent = `R ${total.toFixed(2)}`;
  return total;
}
function calculateLivingTotal(){
  const ids = ['lx_rent','lx_groceries','lx_transport','lx_electricity','lx_water','lx_phone','lx_education','lx_medical','lx_entertain','lx_other1','lx_other2'];
  const total = ids.reduce((s,id)=> s + toNum(document.getElementById(id)?.value), 0);
  document.getElementById('calc_living').textContent = `R ${total.toFixed(2)}`;
  return total;
}
function calculateAllStage2(){
  const A = calculateIncomeTotal();
  const b1 = calculateDeductionsTotal();
  const b2 = calculateDebtTotal();
  const b3 = calculateLivingTotal();
  const B = b1 + b2 + b3;
  document.getElementById('calc_B').textContent = `R ${B.toFixed(2)}`;
  document.getElementById('calc_net').textContent = `R ${(A - b1).toFixed(2)}`;
  document.getElementById('calc_surplus').textContent = `R ${(A - B).toFixed(2)}`;
}

// session saves
function saveStage1ToSession(){
  const blank = document.createElement('canvas'); blank.width = sigCanvas.width; blank.height = sigCanvas.height;
  let sigData = '';
  if (sigCanvas.toDataURL() !== blank.toDataURL()) sigData = sigCanvas.toDataURL('image/png');
  else if (document.getElementById('s1_typedSignature')?.value.trim()) sigData = 'data:text/plain,' + encodeURIComponent(document.getElementById('s1_typedSignature').value.trim());
  const s1 = {
    name: document.getElementById('s1_name')?.value.trim() || '',
    employee: document.getElementById('s1_employee')?.value.trim() || '',
    email: document.getElementById('s1_email')?.value.trim() || '',
    phone: document.getElementById('s1_phone')?.value.trim() || '',
    principal: document.getElementById('s1_principal')?.value.trim() || '',
    interest: document.getElementById('s1_interest')?.value.trim() || '40',
    dueDate: document.getElementById('s1_due')?.value || '',
    signature: sigData
  };
  sessionStorage.setItem('mfc_stage1', JSON.stringify(s1));
}
function saveStage2ToSession(){
  const s2 = {}; document.querySelectorAll('#stage2 input').forEach(i=> s2[i.id]=i.value || ''); sessionStorage.setItem('mfc_stage2', JSON.stringify(s2));
}
function saveStage3ToSession(){
  const s3 = { bank_name: document.getElementById('bank_name')?.value||'', bank_holder: document.getElementById('bank_holder')?.value||'', bank_account: document.getElementById('bank_account')?.value||'', bank_branch: document.getElementById('bank_branch')?.value||'', bank_type: document.getElementById('bank_type')?.value||'' };
  sessionStorage.setItem('mfc_stage3', JSON.stringify(s3));
}

// validation - auto clear warnings on input
function requireStage1Complete(){
  const req = ['s1_name','s1_employee','s1_email','s1_phone','s1_principal','s1_due'];
  return req.every(id => document.getElementById(id) && document.getElementById(id).value && document.getElementById(id).value.toString().trim() !== '');
}
function requireStage2Complete(){
  const incIds = ['inc_basic','inc_allow','inc_comm','inc_interest','inc_maintenance','inc_rental','inc_pension','inc_other1','inc_other2'];
  const expIds = ['ded_tax','ded_pension','debt_personal','lx_rent','lx_groceries'];
  const incOK = incIds.some(id => toNum(document.getElementById(id)?.value) > 0);
  const expOK = expIds.some(id => toNum(document.getElementById(id)?.value) > 0);
  return incOK && expOK;
}
function requireStage3Complete(){
  const bankFields = ['bank_name','bank_holder','bank_account','bank_branch','bank_type'];
  return bankFields.every(id => document.getElementById(id) && document.getElementById(id).value && document.getElementById(id).value.toString().trim() !== '');
}

// submit
async function submitApplication(){
  showStatus('Preparing application...');
  saveStage1ToSession(); saveStage2ToSession(); saveStage3ToSession();

  if(!filesForUpload.id || !filesForUpload.payslip || !filesForUpload.bank || !filesForUpload.proof){
    showStatus('Please upload all required documents before submitting.', true); return;
  }

  let filesPayload = [];
  try{
    filesPayload.push(await fileToBase64(filesForUpload.id));
    filesPayload.push(await fileToBase64(filesForUpload.payslip));
    filesPayload.push(await fileToBase64(filesForUpload.bank));
    filesPayload.push(await fileToBase64(filesForUpload.proof));
  } catch(err){
    showStatus('Error reading files: ' + err, true); return;
  }

  const s1 = JSON.parse(sessionStorage.getItem('mfc_stage1') || '{}');
  const s2 = JSON.parse(sessionStorage.getItem('mfc_stage2') || '{}');
  const s3 = JSON.parse(sessionStorage.getItem('mfc_stage3') || '{}');

  const payload = {
    timestamp: new Date().toISOString(),
    borrowerName: s1.name || document.getElementById('s1_name')?.value || '',
    employeeNo: s1.employee || document.getElementById('s1_employee')?.value || '',
    borrowerEmail: s1.email || document.getElementById('s1_email')?.value || '',
    borrowerPhone: s1.phone || document.getElementById('s1_phone')?.value || '',
    principal: s1.principal || document.getElementById('s1_principal')?.value || '',
    interestRate: s1.interest || document.getElementById('s1_interest')?.value || '40',
    dueDate: s1.dueDate || document.getElementById('s1_due')?.value || '',
    signature: s1.signature || '',
    financial: s2,
    banking: s3,
    files: filesPayload,
    secret: FRONTEND_SECRET || ''
  };

  showStatus('Submitting application...');
  try{
    const resp = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if(resp.ok && data.status === 'success'){
      showStatus('Application submitted successfully — a confirmation has been sent.');
      sessionStorage.removeItem('mfc_stage1'); sessionStorage.removeItem('mfc_stage2'); sessionStorage.removeItem('mfc_stage3');
      filesForUpload = { id:null, payslip:null, bank:null, proof:null }; updateFilePreview();
      setTimeout(()=> window.location.href = 'index.html', 1800);
    } else {
      showStatus('Submission failed: ' + (data.message || JSON.stringify(data)), true);
    }
  }catch(err){
    showStatus('Network error: ' + err, true); console.error(err);
  }
}

// wiring & init
document.addEventListener('DOMContentLoaded', ()=>{
  setupSignature();

  // stage1 inputs
  ['s1_name','s1_employee','s1_email','s1_phone','s1_principal','s1_due','s1_typedSignature'].forEach(id=>{
    const el = document.getElementById(id); if(!el) return;
    el.addEventListener('input', ()=>{
      if(requireStage1Complete()) showStatus('');
      updateAmountAndLate();
    });
  });

  // stage2 inputs
  document.querySelectorAll('#stage2 input').forEach(inp => inp.addEventListener('input', ()=>{
    calculateAllStage2();
    if(requireStage2Complete()) showStatus('');
  }));

  // stage3 inputs
  ['bank_name','bank_holder','bank_account','bank_branch','bank_type'].forEach(id=>{
    const el = document.getElementById(id); if(!el) return;
    el.addEventListener('input', ()=>{ if(requireStage3Complete()) showStatus(''); });
  });

  // file inputs
  document.getElementById('doc_id')?.addEventListener('change', e=>{ filesForUpload.id = e.target.files[0] || null; updateFilePreview(); if(filesForUpload.id) showStatus(''); });
  document.getElementById('doc_payslip')?.addEventListener('change', e=>{ filesForUpload.payslip = e.target.files[0] || null; updateFilePreview(); if(filesForUpload.payslip) showStatus(''); });
  document.getElementById('doc_bank')?.addEventListener('change', e=>{ filesForUpload.bank = e.target.files[0] || null; updateFilePreview(); if(filesForUpload.bank) showStatus(''); });
  document.getElementById('doc_proof')?.addEventListener('change', e=>{ filesForUpload.proof = e.target.files[0] || null; updateFilePreview(); if(filesForUpload.proof) showStatus(''); });

  // nav buttons
  document.getElementById('toStage2')?.addEventListener('click', ()=>{
    if(!requireStage1Complete()){ showStatus('Please complete all required fields in Stage 1', true); return; }
    saveStage1ToSession(); updateAmountAndLate(); setStage(2);
  });
  document.getElementById('backTo1')?.addEventListener('click', ()=> setStage(1));
  document.getElementById('toStage3')?.addEventListener('click', ()=>{
    calculateAllStage2();
    if(!requireStage2Complete()){ showStatus('Please provide income and expense details in Stage 2 to continue', true); return; }
    saveStage2ToSession(); setStage(3);
  });
  document.getElementById('backTo2')?.addEventListener('click', ()=> setStage(2));
  document.getElementById('toStage4')?.addEventListener('click', ()=>{
    if(!requireStage3Complete()){ showStatus('Please complete banking details before proceeding', true); return; }
    saveStage3ToSession(); setStage(4);
  });
  document.getElementById('backTo3')?.addEventListener('click', ()=> setStage(3));

  // submit
  document.getElementById('submitApp')?.addEventListener('click', ()=>{
    if(!filesForUpload.id || !filesForUpload.payslip || !filesForUpload.bank || !filesForUpload.proof){
      showStatus('Please upload all required documents before submitting.', true); return;
    }
    const fn0 = filesForUpload.id.name.toLowerCase();
    const fn1 = filesForUpload.payslip.name.toLowerCase();
    const fn2 = filesForUpload.bank.name.toLowerCase();
    const fn3 = filesForUpload.proof.name.toLowerCase();
    if(!(fn0.includes('id') || fn0.includes('identity') || fn0.includes('passport'))){ showStatus('First file should be your ID.', true); return; }
    if(!(fn1.includes('payslip') || fn1.includes('salary'))){ showStatus('Second file should be your latest payslip.', true); return; }
    if(!(fn2.includes('bank') || fn2.includes('statement'))){ showStatus('Third file should be your bank statement.', true); return; }
    if(!(fn3.includes('residence') || fn3.includes('proof') || fn3.includes('utility'))){ showStatus('Fourth file should be proof of residence.', true); return; }
    submitApplication();
  });

  // restore session if available
  try{
    const s1 = JSON.parse(sessionStorage.getItem('mfc_stage1') || '{}');
    if(s1 && Object.keys(s1).length){
      document.getElementById('s1_name').value = s1.name || '';
      document.getElementById('s1_employee').value = s1.employee || '';
      document.getElementById('s1_email').value = s1.email || '';
      document.getElementById('s1_phone').value = s1.phone || '';
      document.getElementById('s1_principal').value = s1.principal || '';
      document.getElementById('s1_interest').value = s1.interest || '40';
      document.getElementById('s1_due').value = s1.dueDate || '';
      if(s1.signature && s1.signature.startsWith('data:image')){ const img = new Image(); img.onload = function(){ sigCtx.drawImage(img,0,0); }; img.src = s1.signature; }
      else if(s1.signature && s1.signature.startsWith('data:text')) document.getElementById('s1_typedSignature').value = decodeURIComponent(s1.signature.replace('data:text/plain,','')) || '';
      updateAmountAndLate();
    }
  }catch(e){ console.error(e); }

  setStage(1);
  calculateAllStage2();
  updateFilePreview();
});
