import {csvRows,parseRows} from './engine.mjs';
const xml = s => {const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.querySelector('parsererror'))throw Error('Invalid workbook XML.');return doc;};
async function unzip(buf) {
  const u=new Uint8Array(buf),v=new DataView(buf);let end=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('Not a valid XLSX archive.');let p=v.getUint32(end+16,true),count=v.getUint16(end+10,true);
  if(count>3000)throw Error('Workbook has too many entries.');
  const map=new Map();let total=0;const decoder=new TextDecoder();
  for(let i=0;i<count;i++){
    if(p+46>u.length||v.getUint32(p,true)!==0x02014b50)throw Error('Invalid ZIP central directory.');
    const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),full=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),ex=v.getUint16(p+30,true),co=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
    const name=decoder.decode(u.slice(p+46,p+46+nl));p+=46+nl+ex+co;
    if(!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(name))continue;
    total+=full;if(total>50*1024*1024)throw Error('Workbook XML exceeds 50 MB.');
    if(off+30>u.length||v.getUint32(off,true)!==0x04034b50)throw Error('Invalid ZIP entry.');
    const start=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true);if(start+size>u.length)throw Error('Truncated workbook.');
    if(method===0)map.set(name,decoder.decode(u.slice(start,start+size)));
    else if(method===8){
      const reader=new Blob([u.slice(start,start+size)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let chunks=[],length=0;
      while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>full||length>50*1024*1024){await reader.cancel();throw Error('Invalid workbook expansion.');}chunks.push(value);}
      map.set(name,await new Blob(chunks).text());
    }else throw Error('Unsupported workbook compression.');
  }return map;
}
async function xlsxRows(buf){
  const files=await unzip(buf),shared=files.has('xl/sharedStrings.xml')?[...xml(files.get('xl/sharedStrings.xml')).getElementsByTagNameNS('*','si')].map(si=>[...si.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')):[];
  const sheets=[];
  for(const [name,data] of files)if(name.includes('/worksheets/')){
    const rows=[...xml(data).getElementsByTagNameNS('*','row')].map(r=>{
      const row=[];for(const cell of r.getElementsByTagNameNS('*','c')){
        const ref=cell.getAttribute('r')||'A1',col=ref.match(/^[A-Z]+/)?.[0]||'A';let idx=0;for(const c of col)idx=idx*26+c.charCodeAt(0)-64;
        if(idx>256)continue;const type=cell.getAttribute('t'),v=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';
        row[idx-1]=type==='s'?shared[Number(v)]??'':type==='inlineStr'?[...cell.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''):v;
      }return Array.from({length:row.length},(_,i)=>row[i]??'');
    });sheets.push(rows);
  }return sheets;
}
export async function importReport(file){
  if(file.size>25*1024*1024)throw Error('File exceeds the 25 MB import limit.');
  const ext=file.name.split('.').pop().toLowerCase();let tables;
  if(ext==='xlsx')tables=await xlsxRows(await file.arrayBuffer());
  else if(['html','htm'].includes(ext)){
    let raw=await file.arrayBuffer(),b=new Uint8Array(raw);
    const text=new TextDecoder(b[0]===0xff&&b[1]===0xfe?'utf-16le':b[0]===0xfe&&b[1]===0xff?'utf-16be':'utf-8').decode(raw);
    const cleaned=text.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|iframe|object|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<(\/?)([a-z][a-z0-9:-]*)\b[^>]*>/gi,(_,slash,tag)=>['table','thead','tbody','tfoot','tr','td','th'].includes(tag.toLowerCase())?'<'+slash+tag.toLowerCase()+'>':'');
    const doc=new DOMParser().parseFromString(cleaned,'text/html');tables=[...doc.querySelectorAll('table')].map(table=>[...table.rows].map(row=>[...row.cells].map(cell=>cell.textContent.trim())));
  }else if(ext==='csv'||ext==='tsv')tables=[csvRows(await file.text())];
  else throw Error('Use XLSX, HTML, CSV or TSV (not legacy XLS).');
  let error;const results=[];
  for(const table of tables){try{results.push(parseRows(table));}catch(e){error=e;}}
  if(!results.length)throw error||Error('No usable deals table found.');
  return results.sort((a,b)=>b.trades.length-a.trades.length)[0];
}
