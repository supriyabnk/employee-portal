function salary(){const m=ME(),mode=ui.sm||'',rows=S.pay.filter(p=>p.empId===m.id&&(!mode||p.mode===mode)).sort((a,b)=>a.date.localeCompare(b.date));let run=0;
 const body=rows.map(p=>{run+=p.type==='Credit'?p.amount:-p.amount;return{p,run}}).reverse(),cr=rows.filter(p=>p.type==='Credit').reduce((a,p)=>a+p.amount,0),db=rows.filter(p=>p.type==='Debit').reduce((a,p)=>a+p.amount,0);
 $('#app').innerHTML=`<h1>Salary &amp; Stipend</h1><p class="sub">Your credit and debit statement.</p>
 <div class="row"><div><label>Show</label><select id="sf"><option value="">All records</option><option ${mode==='Bank deposit'?'selected':''}>Bank deposit</option><option ${mode==='Wallet'?'selected':''}>Wallet</option></select></div><button class="p" id="dl">⬇ Download PDF</button></div>
 <div class="grid g4"><div class="card stat"><b class="cr">${money(cr)}</b><span>Total received</span></div><div class="card stat"><b class="db">${money(db)}</b><span>Total deducted</span></div><div class="card stat"><b>${money(cr-db)}</b><span>Net</span></div></div>
 <div class="card tw">${body.length?`<table><tr><th>Date</th><th>Category</th><th>Mode</th><th>Reference</th><th>Credit</th><th>Debit</th><th>Balance</th><th></th></tr>${body.map(({p,run})=>`<tr><td>${p.date}</td><td>${H(p.cat)}${p.note?`<br><small style="color:var(--mut)">${H(p.note)}</small>`:''}</td><td><span class="pill ${p.mode==='Wallet'?'pr':'hl'}">${p.mode}</span></td><td>${H(p.ref)}</td><td class="cr">${p.type==='Credit'?money(p.amount):''}</td><td class="db">${p.type==='Debit'?money(p.amount):''}</td><td>${money(run)}</td><td>${p.type==='Credit'?`<button class="s" data-r="${p.id}">⬇ Receipt</button>`:''}</td></tr>`).join('')}</table>`:'<div class="empty">No records yet.</div>'}</div>`;
 document.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{const p=S.pay.find(x=>x.id===b.dataset.r),t=b.textContent;if(!p)return;b.disabled=true;b.textContent='Preparing…';
  try{await salaryReceipt(m,p);toast('Receipt downloaded')}catch(e){console.error(e);toast('Could not create the receipt. Please refresh and try again.','err')}
  b.disabled=false;b.textContent=t});
 $('#sf').onchange=e=>{ui.sm=e.target.value;salary()};
 $('#dl').onclick=async ev=>{const b=ev.currentTarget,t=b.textContent;b.disabled=true;b.textContent='Preparing PDF…';
  try{await salaryStatement(m,rows,mode);toast('Salary statement downloaded')}catch(e){console.error(e);toast('Could not create the PDF. Please refresh and try again.','err')}
  b.disabled=false;b.textContent=t}}
if(ME())salary();
