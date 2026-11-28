// Salary / stipend receipt -> PDF on the Ashokam letterhead (runs fully in the browser).
// One receipt per credited entry. The invoice number is created once per entry, stored with it, and never changes.
(function(){
const PW=595.28,PH=783.7,ML=33,MR=562;
const C=h=>{const n=parseInt(h.slice(1),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
const NAVY='#1B2A5B',MUT='#667085',LINE='#D5DAE6';
const loadLib=()=>window.PDFLib?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='shared/js/pdf-lib.min.js';s.onload=ok;s.onerror=()=>no(new Error('Could not load the PDF library'));document.head.appendChild(s)});

// ---- invoice number: 5 digits, unique per entry, fixed once issued ----
function invoiceNo(p){
 if(!p.inv){
  const used=new Set(S.pay.map(x=>x.inv).filter(Boolean));let h=2166136261;
  for(const ch of String(p.id)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}
  let n=10000+h%90000;while(used.has(n))n=n<99999?n+1:10000;
  p.inv=n;save()}
 return 'AIPL/083-07/SR/'+p.inv}

// ---- amount in words (lakh / crore style) ----
const ONES=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],
 TENS=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
const two=n=>n<20?ONES[n]:TENS[n/10|0]+(n%10?' '+ONES[n%10]:'');
const three=n=>(n>=100?ONES[n/100|0]+' Hundred'+(n%100?' ':''):'')+(n%100?two(n%100):'');
function words(amount){
 const t=Math.round(amount*100);let r=Math.floor(t/100);const ps=t%100;
 const cr=Math.floor(r/1e7);r%=1e7;const lk=Math.floor(r/1e5);r%=1e5;const th=Math.floor(r/1e3);r%=1e3;
 const parts=[cr&&three(cr)+' Crore',lk&&three(lk)+' Lakh',th&&three(th)+' Thousand',r&&three(r)].filter(Boolean);
 let s=parts.join(' ');if(!s&&!ps)s='Zero';
 return (s?s+' Rupees':'')+(ps?(s?' and ':'')+two(ps)+' Paisa':'')+' Only'}

async function salaryReceipt(m,p){
 await loadLib();
 const{PDFDocument,StandardFonts,rgb}=PDFLib;
 const doc=await PDFDocument.create();
 const F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold);
 const r=await fetch('assets/letterhead.jpg');if(!r.ok)throw new Error('Letterhead image missing');
 const bg=await doc.embedJpg(await r.arrayBuffer());
 const col=h=>rgb(...C(h));
 const seen={};
 const san=s=>Array.from(String(s??'').replace(/\s+/g,' ').trim().normalize('NFC')).map(ch=>{
  if(seen[ch]!==undefined)return seen[ch];let o;
  try{F.encodeText(ch);o=ch}catch(e){const d=ch.normalize('NFD').replace(/[\u0300-\u036f]/g,'');try{F.encodeText(d);o=d}catch(e2){o='?'}}
  return seen[ch]=o}).join('');
 const wrap=(t,f,sz,w)=>{const out=[];let cur='';
  for(const wd of san(t).split(' ')){const x=cur?cur+' '+wd:wd;if(f.widthOfTextAtSize(x,sz)<=w){cur=x;continue}
   if(cur)out.push(cur);cur=wd;
   while(f.widthOfTextAtSize(cur,sz)>w&&cur.length>1){let i=cur.length-1;while(i>1&&f.widthOfTextAtSize(cur.slice(0,i),sz)>w)i--;out.push(cur.slice(0,i));cur=cur.slice(i)}}
  out.push(cur);return out};

 const inv=invoiceNo(p),date=String(p.date||'').replace(/-/g,'/');   // date of the entry, not the download date
 const page=doc.addPage([PW,PH]);page.drawImage(bg,{x:0,y:0,width:PW,height:PH});
 const T=(t,x,y,o={})=>{const f=o.b?B:F,s=o.s||10,tx=san(t),w=f.widthOfTextAtSize(tx,s);
  page.drawText(tx,{x:o.r?x-w:o.c?x-w/2:x,y:PH-y,size:s,font:f,color:col(o.col||'#14213D')})};
 const box=(x,y,w,h,o={})=>page.drawRectangle({x,y:PH-y-h,width:w,height:h,color:o.fill?col(o.fill):undefined,opacity:o.op??1,borderColor:o.line?col(o.line):undefined,borderWidth:o.line?(o.bw||.6):0});
 const hline=(y,x1,x2,c=LINE,t=.5)=>page.drawLine({start:{x:x1,y:PH-y},end:{x:x2,y:PH-y},thickness:t,color:col(c)});

 // header row + title
 T('Invoice No.: '+inv,ML,201,{b:1,s:10.5});T('Date: '+date,MR,201,{b:1,s:10.5,r:1});
 const title=san(((p.cat||'Salary')+' Receipt').toUpperCase());let ts=16;
 while(B.widthOfTextAtSize(title,ts)>158&&ts>9)ts-=.5;
 T(title,PW/2,229-(16-ts)/2,{b:1,s:ts,c:1,col:NAVY});

 // payment details
 let y=252;
 T('Payment details',ML,y+8,{b:1,s:11.5,col:NAVY});y+=18;
 const noteLines=p.note?wrap(p.note,F,9.5,MR-ML-165).slice(0,3):[];
 const det=[['Received by',m.name],['Employee ID',String(m.id||'').toUpperCase()],['Position',[m.pos,m.type].filter(Boolean).join(' | ')||'-'],
  ['Category',p.cat],['Payment mode',p.mode],['Reference / Txn no.',p.ref||'-']];
 for(const[l,v]of det){T(l,ML+6,y+14,{s:9,col:MUT});T(v,ML+160,y+14,{b:l==='Received by',s:9.5});y+=22;hline(y,ML,MR)}
 if(noteLines.length){T('Note',ML+6,y+14,{s:9,col:MUT});noteLines.forEach((ln,i)=>T(ln,ML+160,y+14+i*11.5,{s:9.5}));y+=Math.max(22,noteLines.length*11.5+10);hline(y,ML,MR)}

 // amount
 y+=18;
 const wl=wrap(words(p.amount),B,9.5,MR-ML-40);
 const bh=82+(wl.length-1)*12;
 box(ML,y,MR-ML,bh,{fill:'#E8EEFC',op:.92,line:LINE});
 T('AMOUNT CREDITED',ML+14,y+19,{b:1,s:7.5,col:MUT});
 T(money(p.amount),ML+14,y+42,{b:1,s:20,col:NAVY});
 T('IN WORDS',ML+14,y+60,{b:1,s:7.5,col:MUT});
 wl.forEach((ln,i)=>T(ln,ML+14,y+72+i*12,{b:1,s:9.5}));
 y+=bh+26;

 // acknowledgement
 const ack=`This is to acknowledge that ${m.name} has received ${money(p.amount)} from Ashokam Infotech Pvt. Ltd. as ${p.cat} through ${p.mode}${p.ref?` (Ref: ${p.ref})`:''}, dated ${date}.`;
 wrap(ack,F,9.5,MR-ML).forEach((ln,i)=>T(ln,ML,y+i*13,{s:9.5}));

 // receiver signature (left) and company signature (right)
 hline(668,ML,ML+170,NAVY,.8);
 T(m.name,ML,682,{b:1,s:10});T(m.pos||m.type||'',ML,695,{s:10});T('(Signature of receiver)',ML,707,{s:7.5,col:MUT});
 T('Regards,',MR,662,{s:10,r:1});T('Alok Sinha',MR,675,{b:1,s:10,r:1});T('Finance, Co-founder',MR,688,{s:10,r:1});T('Ashokam Infotech Pvt. Ltd.',MR,701,{s:10,r:1});

 doc.setTitle('Receipt '+inv+' - '+san(m.name));doc.setAuthor('Ashokam Infotech Pvt. Ltd.');doc.setSubject(inv);doc.setCreator('Ashokam Employee Portal');
 const bytes=await doc.save();
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');
 a.href=url;a.download='Receipt_'+inv.replace(/\//g,'-')+'.pdf';
 document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},5000);
 return inv}
window.salaryReceipt=salaryReceipt;
})();
