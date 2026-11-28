// Salary & stipend statement -> PDF on the Ashokam letterhead (runs fully in the browser).
(function(){
const PW=595.28,PH=783.7,ML=33,MR=562;
const C=h=>{const n=parseInt(h.slice(1),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
const NAVY='#1B2A5B',MUT='#667085',LINE='#D5DAE6',CR='#12A150',DB='#D92D20';
const COLS=[['Date',58],['Category',112],['Mode',60],['Reference',80],['Credit (NPR)',72],['Debit (NPR)',72],['Balance (NPR)',75]]; // = 529pt
const loadLib=()=>window.PDFLib?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='shared/js/pdf-lib.min.js';s.onload=ok;s.onerror=()=>no(new Error('Could not load the PDF library'));document.head.appendChild(s)});
const bytesOf=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
const num=n=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});

async function embedPhoto(doc,src){
 if(!src)return null;
 try{const m=/^data:image\/(png|jpe?g);base64,(.*)$/i.exec(src);if(m)return /png/i.test(m[1])?await doc.embedPng(bytesOf(m[2])):await doc.embedJpg(bytesOf(m[2]))}catch(e){}
 try{const img=await new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=no;i.src=src});
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);
  return await doc.embedJpg(bytesOf(c.toDataURL('image/jpeg',.92).split(',')[1]))}catch(e){return null}}

// m = employee, rows = their payment entries (any order), mode = '' or the active filter
async function salaryStatement(m,rows,mode){
 await loadLib();
 const{PDFDocument,StandardFonts,rgb,pushGraphicsState,popGraphicsState,moveTo,appendBezierCurve,closePath,clip,endPath}=PDFLib;
 const doc=await PDFDocument.create();
 const F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold);
 const r=await fetch('assets/letterhead.jpg');if(!r.ok)throw new Error('Letterhead image missing');
 const bg=await doc.embedJpg(await r.arrayBuffer());
 const photo=await embedPhoto(doc,m.photo);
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

 const now=new Date(),ymd=now.getFullYear()+'/'+String(now.getMonth()+1).padStart(2,'0')+'/'+String(now.getDate()).padStart(2,'0');
 const ref='AIPL/083-07/SS/'+(10000+crypto.getRandomValues(new Uint32Array(1))[0]%90000);

 // ---- rows: oldest first with running balance ----
 const sorted=[...rows].sort((a,b)=>String(a.date).localeCompare(b.date));
 let run=0,cr=0,db=0;const data=[];
 for(const p of sorted){
  const credit=p.type==='Credit';run+=credit?p.amount:-p.amount;credit?cr+=p.amount:db+=p.amount;
  const catL=wrap(p.cat||'-',F,8.5,COLS[1][1]-10),noteL=p.note?wrap(p.note,F,7.5,COLS[1][1]-10).slice(0,3):[],refL=wrap(p.ref||'-',F,8.5,COLS[3][1]-10);
  const nl=Math.max(catL.length+noteL.length*.85,refL.length);
  data.push({p,credit,run,catL,noteL,refL,cells:[String(p.date).replace(/-/g,'/'),null,san(p.mode),null,credit?num(p.amount):'',credit?'':num(p.amount),num(run)],h:Math.max(16,nl*10.5+6)});
 }

 const CH=118,TOP=252,Y1=TOP+CH+22+18+12+18,Y2=TOP+18;
 const plan=limit=>{const pgs=[[]];let y=Y1;for(const rw of data){if(y+rw.h>limit&&pgs[pgs.length-1].length){pgs.push([]);y=Y2}pgs[pgs.length-1].push(rw);y+=rw.h}return{pgs,end:y}};
 let P=plan(712);if(P.end>645)P=plan(640);
 const total=P.pgs.length;

 let page;
 const T=(t,x,y,o={})=>{const f=o.b?B:F,s=o.s||10,tx=san(t),w=f.widthOfTextAtSize(tx,s);
  page.drawText(tx,{x:o.r?x-w:o.c?x-w/2:x,y:PH-y,size:s,font:f,color:col(o.col||'#14213D')})};
 const box=(x,y,w,h,o={})=>page.drawRectangle({x,y:PH-y-h,width:w,height:h,color:o.fill?col(o.fill):undefined,opacity:o.op??1,borderColor:o.line?col(o.line):undefined,borderWidth:o.line?(o.bw||.6):0});
 const hline=(y,x1,x2,c=LINE)=>page.drawLine({start:{x:x1,y:PH-y},end:{x:x2,y:PH-y},thickness:.5,color:col(c)});
 const newPage=n=>{page=doc.addPage([PW,PH]);page.drawImage(bg,{x:0,y:0,width:PW,height:PH});
  T('Ref No.: '+ref,ML,201,{b:1,s:10.5});T('Date: '+ymd,MR,201,{b:1,s:10.5,r:1});
  T('SALARY STATEMENT',PW/2,229,{b:1,s:16,c:1,col:NAVY});
  T('Page '+n+' of '+total,ML,719,{s:7.5,col:MUT})};
 const tableHead=y=>{box(ML,y,MR-ML,18,{fill:NAVY});let x=ML;COLS.forEach(([h,w],i)=>{i>3?T(h,x+w-5,y+12.2,{b:1,s:8,col:'#FFFFFF',r:1}):T(h,x+5,y+12.2,{b:1,s:8,col:'#FFFFFF'});x+=w})};

 // ---- page 1: employee profile (same card as the attendance report) ----
 newPage(1);
 box(ML,TOP,MR-ML,CH,{fill:'#FFFFFF',op:.92,line:LINE});
 const R=40,cx=ML+18+R,cy=TOP+CH/2;
 if(photo){const k=Math.max(2*R/photo.width,2*R/photo.height),w=photo.width*k,h=photo.height*k,K=.5523*R,X=cx,Y=PH-cy;
  const dy=Math.min(Math.max((h-2*R)*.22,0),h-2*R);
  page.pushOperators(pushGraphicsState(),moveTo(X+R,Y),appendBezierCurve(X+R,Y+K,X+K,Y+R,X,Y+R),appendBezierCurve(X-K,Y+R,X-R,Y+K,X-R,Y),
   appendBezierCurve(X-R,Y-K,X-K,Y-R,X,Y-R),appendBezierCurve(X+K,Y-R,X+R,Y-K,X+R,Y),closePath(),clip(),endPath());
  page.drawImage(photo,{x:cx-w/2,y:Y-h/2-(h-2*R)/2+dy,width:w,height:h});page.pushOperators(popGraphicsState())}
 else{page.drawCircle({x:cx,y:PH-cy,size:R,color:col('#E8EEFC')});T((san(m.name)[0]||'?').toUpperCase(),cx,cy+11,{b:1,s:30,c:1,col:NAVY})}
 page.drawCircle({x:cx,y:PH-cy,size:R,borderColor:col('#D9DCE4'),borderWidth:2});
 const tx=ML+18+2*R+26;
 T(m.name,tx,TOP+31,{b:1,s:16,col:NAVY});
 T([m.pos,m.type].filter(Boolean).join('  \u00B7  '),tx,TOP+46,{s:9.5,col:MUT});
 hline(TOP+57,tx,MR-16);
 const fld=(l,v,x,y)=>{T(l.toUpperCase(),x,y,{b:1,s:7,col:MUT});T(v||'-',x,y+12,{s:10})};
 const c2=tx+120,c3=tx+240;
 fld('Employee ID',String(m.id||'').toUpperCase(),tx,TOP+71);fld('Date of birth',m.dob,c2,TOP+71);fld('Joining date',m.join,c3,TOP+71);
 fld('Phone',m.phone,tx,TOP+95);fld('Email',m.email,c2,TOP+95);

 // ---- summary ----
 let y=TOP+CH+22;
 T('Statement'+(mode?' - '+mode:'')+(sorted.length?'  ('+String(sorted[0].date).replace(/-/g,'/')+' to '+String(sorted[sorted.length-1].date).replace(/-/g,'/')+')':''),ML,y,{b:1,s:11.5,col:NAVY});
 y+=18;let x=ML;
 for(const[l,v,c]of[['Total received',cr,CR],['Total deducted',db,DB],['Net',cr-db,NAVY]]){
  box(x,y-7,8,8,{fill:c});const t=l+': NPR '+num(v);T(t,x+12,y,{s:9,b:1});x+=12+B.widthOfTextAtSize(san(t),9)+18}

 // ---- table ----
 if(!data.length){tableHead(Y1-18);T('No records yet.',ML+5,Y1+14,{s:9,col:MUT})}
 P.pgs.forEach((pg,pi)=>{
  if(pi)newPage(pi+1);
  let ty=pi?TOP:Y1-18;tableHead(ty);ty+=18;
  for(const rw of pg){
   if(rw.credit===false)box(ML,ty,MR-ML,rw.h,{fill:'#FDE8E6',op:.7});
   let cx2=ML;
   COLS.forEach(([h,w],ci)=>{
    if(ci===1){rw.catL.forEach((ln,i)=>T(ln,cx2+5,ty+10.8+i*10.5,{s:8.5}));rw.noteL.forEach((ln,i)=>T(ln,cx2+5,ty+10.8+rw.catL.length*10.5+i*9,{s:7.5,col:MUT}))}
    else if(ci===3)rw.refL.forEach((ln,i)=>T(ln,cx2+5,ty+10.8+i*10.5,{s:8.5}));
    else if(ci>3){if(rw.cells[ci])T(rw.cells[ci],cx2+w-5,ty+10.8,{s:8.5,r:1,b:ci===6||ci===4&&rw.credit||ci===5&&!rw.credit,col:ci===4?CR:ci===5?DB:undefined})}
    else T(rw.cells[ci],cx2+5,ty+10.8,{s:8.5});
    cx2+=w});
   ty+=rw.h;hline(ty,ML,MR)}
 });

 // ---- signature ----
 T('Regards,',MR,662,{s:10,r:1});T('Alok Sinha',MR,675,{b:1,s:10,r:1});T('Finance, Co-founder',MR,688,{s:10,r:1});T('Ashokam Infotech Pvt. Ltd.',MR,701,{s:10,r:1});

 doc.setTitle('Salary Statement - '+san(m.name));doc.setAuthor('Ashokam Infotech Pvt. Ltd.');doc.setSubject(ref);doc.setCreator('Ashokam Employee Portal');
 const bytes=await doc.save();
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');
 a.href=url;a.download='Salary_Statement_'+san(m.name).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'')+'_'+ymd.replace(/\//g,'-')+'.pdf';
 document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},5000);
 return ref}
window.salaryStatement=salaryStatement;
})();
