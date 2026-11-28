// Attendance report -> PDF on the Ashokam letterhead (runs fully in the browser, no server needed).
// Uses shared/js/pdf-lib.min.js (loaded on first download) and assets/letterhead.jpg (the letterhead artwork).
(function(){
const PW=595.28,PH=783.7,ML=33,MR=562;            // page size and side margins (pt) - same proportions as the letterhead
const C=(h)=>{const n=parseInt(h.slice(1),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]};
const NAVY='#1B2A5B',MUT='#667085',LINE='#D5DAE6',GOLD='#F5A800';
const KIND={ // status text, text colour, row fill
 present:['Present','#12A150',null],leave:['Leave','#B7791F','#FDF3DC'],holiday:['Holiday','#6B46C1','#EFE8FB'],
 absent:['Absent','#D92D20','#FDE8E6'],wk:['Weekly off','#667085','#EEF0F4'],nj:['Not joined','#667085','#EEF0F4'],'':['-','#667085',null]};
const COLS=[['Date',58],['Day',32],['Status',62],['Check-in',48],['Check-out',50],['Hours',40],['Method',56],['Remarks',183]]; // = 529pt

const loadLib=()=>window.PDFLib?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='shared/js/pdf-lib.min.js';s.onload=ok;s.onerror=()=>no(new Error('Could not load the PDF library'));document.head.appendChild(s)});
const bytesOf=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));

async function embedPhoto(doc,src){
 if(!src)return null;
 try{const m=/^data:image\/(png|jpe?g);base64,(.*)$/i.exec(src);if(m)return /png/i.test(m[1])?await doc.embedPng(bytesOf(m[2])):await doc.embedJpg(bytesOf(m[2]))}catch(e){}
 try{const img=await new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=no;i.src=src});
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);
  return await doc.embedJpg(bytesOf(c.toDataURL('image/jpeg',.92).split(',')[1]))}catch(e){return null}}

async function attendanceReport(m,month){
 await loadLib();
 const{PDFDocument,StandardFonts,rgb,pushGraphicsState,popGraphicsState,moveTo,appendBezierCurve,closePath,clip,endPath}=PDFLib;
 const doc=await PDFDocument.create();
 const F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold);
 const r=await fetch('assets/letterhead.jpg');if(!r.ok)throw new Error('Letterhead image missing');
 const bg=await doc.embedJpg(await r.arrayBuffer());
 const photo=await embedPhoto(doc,m.photo);
 const col=h=>rgb(...C(h));

 // Standard PDF fonts only cover Latin characters: swap anything else for a close match or "?"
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

 // ---- reference number + download date ----
 const now=new Date(),ymd=now.getFullYear()+'/'+String(now.getMonth()+1).padStart(2,'0')+'/'+String(now.getDate()).padStart(2,'0');
 const ref='AIPL/083-07/AL/'+(10000+crypto.getRandomValues(new Uint32Array(1))[0]%90000);

 // ---- data rows for the month ----
 const[yy,mo]=month.split('-').map(Number),nDays=new Date(yy,mo,0).getDate(),DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const st=stat(m.id,month);let mins=0;
 const rows=[];
 for(let d=1;d<=nDays;d++){
  const ds=month+'-'+String(d).padStart(2,'0'),i=dayInfo(m.id,ds),rec=i.r||{},k=KIND[i.k]?i.k:'';
  const a=/^(\d{1,2}):(\d{2})/.exec(rec.in||''),b=/^(\d{1,2}):(\d{2})/.exec(rec.out||'');let hrs='-';
  if(i.k==='present'&&a&&b){const t=(+b[1]*60+ +b[2])-(+a[1]*60+ +a[2]);if(t>=0){mins+=t;hrs=Math.floor(t/60)+'h '+String(t%60).padStart(2,'0')+'m'}}
  const remarks=i.k==='holiday'?i.t:(rec.reason||'');
  const cells=[ds.replace(/-/g,'/'),DOW[new Date(yy,mo-1,d).getDay()],KIND[k][0],i.k==='present'?(rec.in||'-'):'-',i.k==='present'?(rec.out||'-'):'-',hrs,i.k==='present'?(rec.method||'-'):'-',remarks||'-'].map(san);
  const lines=wrap(cells[7],F,8.5,COLS[7][1]-10);
  rows.push({cells,k,lines,h:Math.max(16,lines.length*10.5+6)});
 }

 // ---- layout: first page has the profile block, later pages only the table ----
 const CH=118,TOP=252,Y1=TOP+CH+22+18+12+18,Y2=TOP+18; // y (from top) where rows start on page 1 / later pages
 const plan=limit=>{const pgs=[[]];let y=Y1;for(const rw of rows){if(y+rw.h>limit&&pgs[pgs.length-1].length){pgs.push([]);y=Y2}pgs[pgs.length-1].push(rw);y+=rw.h}return{pgs,end:y}};
 let P=plan(712);if(P.end>645)P=plan(640); // keep room for the signature on the last page
 const total=P.pgs.length;

 // ---- drawing helpers (y measured from the top of the page) ----
 let page;
 const T=(t,x,y,o={})=>{const f=o.b?B:F,s=o.s||10,tx=san(t),w=f.widthOfTextAtSize(tx,s);
  page.drawText(tx,{x:o.r?x-w:o.c?x-w/2:x,y:PH-y,size:s,font:f,color:col(o.col||'#14213D')})};
 const box=(x,y,w,h,o={})=>page.drawRectangle({x,y:PH-y-h,width:w,height:h,color:o.fill?col(o.fill):undefined,opacity:o.op??1,borderColor:o.line?col(o.line):undefined,borderWidth:o.line?(o.bw||.6):0});
 const hline=(y,x1,x2,c=LINE)=>page.drawLine({start:{x:x1,y:PH-y},end:{x:x2,y:PH-y},thickness:.5,color:col(c)});
 const newPage=n=>{page=doc.addPage([PW,PH]);page.drawImage(bg,{x:0,y:0,width:PW,height:PH});
  T('Ref No.: '+ref,ML,201,{b:1,s:10.5});T('Date: '+ymd,MR,201,{b:1,s:10.5,r:1});
  T('ATTENDANCE LOG',PW/2,229,{b:1,s:16,c:1,col:NAVY});
  T('Page '+n+' of '+total,ML,719,{s:7.5,col:MUT})};
 const tableHead=y=>{box(ML,y,MR-ML,18,{fill:NAVY});let x=ML;for(const[h,w]of COLS){T(h,x+5,y+12.2,{b:1,s:8,col:'#FFFFFF'});x+=w}};

 // ---- page 1: employee profile ----
 newPage(1);
 box(ML,TOP,MR-ML,CH,{fill:'#FFFFFF',op:.92,line:LINE});
 const R=40,cx=ML+18+R,cy=TOP+CH/2;                               // round photo, filled edge to edge
 if(photo){const k=Math.max(2*R/photo.width,2*R/photo.height),w=photo.width*k,h=photo.height*k,K=.5523*R,X=cx,Y=PH-cy;
  const dy=Math.min(Math.max((h-2*R)*.22,0),h-2*R);                // keep the head in frame: crop more from the bottom than the top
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

 // ---- period + summary ----
 let y=TOP+CH+22;
 T('Attendance for '+MN[mo-1]+' '+yy,ML,y,{b:1,s:11.5,col:NAVY});
 y+=18;let x=ML;
 for(const[k,n]of[['present',st.present],['leave',st.leave],['holiday',st.holiday],['absent',st.absent]]){
  box(x,y-7,8,8,{fill:KIND[k][1]});const t=KIND[k][0]+' '+n;T(t,x+12,y,{s:9,b:1});x+=12+B.widthOfTextAtSize(t,9)+16}
 T('Total hours: '+Math.floor(mins/60)+'h '+String(mins%60).padStart(2,'0')+'m',MR,y,{s:9,b:1,r:1,col:NAVY});

 // ---- table ----
 P.pgs.forEach((pg,pi)=>{
  if(pi)newPage(pi+1);
  let ty=pi?TOP:Y1-18;tableHead(ty);ty+=18;
  for(const rw of pg){
   const fill=KIND[rw.k][2];if(fill)box(ML,ty,MR-ML,rw.h,{fill,op:.92});
   let cx=ML;
   rw.cells.forEach((c,ci)=>{
    if(ci===7)rw.lines.forEach((ln,li)=>T(ln,cx+5,ty+11+li*10.5,{s:8.5}));
    else T(c,cx+5,ty+10.8,{s:8.5,b:ci===2,col:ci===2?KIND[rw.k][1]:undefined});
    cx+=COLS[ci][1]});
   ty+=rw.h;hline(ty,ML,MR)}
 });

 // ---- signature block (bottom right of the last page, as on the letterhead) ----
 T('Regards,',MR,662,{s:10,r:1});T('Sunny Agarwal',MR,675,{b:1,s:10,r:1});T('Team Lead',MR,688,{s:10,r:1});T('Ashokam Infotech Pvt. Ltd.',MR,701,{s:10,r:1});

 doc.setTitle('Attendance Log - '+san(m.name)+' - '+MN[mo-1]+' '+yy);doc.setAuthor('Ashokam Infotech Pvt. Ltd.');doc.setSubject(ref);doc.setCreator('Ashokam Employee Portal');
 const bytes=await doc.save();
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');
 a.href=url;a.download='Attendance_Report_'+san(m.name).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'')+'_'+month+'.pdf';
 document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},5000);
 return ref}
window.attendanceReport=attendanceReport;
})();
