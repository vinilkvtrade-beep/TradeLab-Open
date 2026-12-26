/** TradeLab Open – pure analysis routines. No network or external dependencies. */
export const n = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  let s = String(v ?? '').trim().replace(/[\s\u00a0$€£]/g,'');
  if (!s) return NaN;
  if (/^\(.*\)$/.test(s)) s='-'+s.slice(1,-1);
  if (s.includes(',') && !s.includes('.')) s=/,\d{1,2}$/.test(s)?s.replace(',','.'):s.replaceAll(',','');
  else s=s.replaceAll(',','');
  return Number(s);
};
export const normalize = s => String(s??'').trim().toLowerCase().replace(/[\s_\-]+/g,' ');
export function dateISO(v) {
  if(typeof v==='number' || /^\d{5}(\.\d+)?$/.test(String(v))) {
    const x=Number(v); if(x>20000&&x<90000)return new Date(Date.UTC(1899,11,30)+Math.round(x*86400000)).toISOString();
  }
  const s=String(v??'').trim().replace(/^(\d{4})[./](\d{2})[./](\d{2})/,'$1-$2-$3').replace(' ','T');
  if(!/^\d{4}-\d{2}-\d{2}/.test(s))return null;
  const d=new Date(s.length===10?s+'T00:00:00Z':(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)?s:s+'Z'));
  return Number.isNaN(+d)?null:d.toISOString();
}
export function csvRows(input) {
  const text=input.replace(/^\uFEFF/,''); const first=text.split(/\r?\n/).find(x=>x.trim())||'';
  const delimiter=['\t',';',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[]; let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
    else if(c===delimiter&&!quoted){row.push(field);field='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field='';}
    else field+=c;
  }
  if(quoted)throw Error('CSV has an unclosed quoted field.');
  row.push(field);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
export function parseRows(rows) {
  const keys={time:['time','date','close time','exit time','datetime','close date'],profit:['profit','net profit','pnl','p&l','net pnl','p/l'],commission:['commission'],fee:['fee','fees'],swap:['swap'],direction:['direction','entry'],symbol:['symbol','instrument'],type:['type','side'],balance:['balance']};
  let header=-1,ix={};
  for(let i=0;i<rows.length;i++){
    const normalized=rows[i].map(normalize); const map={};
    for(const [k,aliases] of Object.entries(keys))map[k]=normalized.findIndex(x=>aliases.includes(x));
    if(map.time>=0&&map.profit>=0){header=i;ix=map;break;}
  }
  if(header<0)throw Error('No dated P/L table found. Use the MT5 Deals export or CSV with time/profit columns.');
  const out=[]; let skipped=0,deposit=0; const ledger=ix.direction>=0;
  for(const row of rows.slice(header+1)){
    const time=dateISO(row[ix.time]); if(!time)continue;
    const type=normalize(row[ix.type]), direction=normalize(row[ix.direction]);
    const profit=n(row[ix.profit]); const costs=['commission','fee','swap'].reduce((a,k)=>a+(Number.isFinite(n(row[ix[k]]))?n(row[ix[k]]):0),0);
    if(['balance','credit','deposit','withdrawal'].includes(type)){if(!out.length&&Number.isFinite(profit)&&profit>0)deposit+=profit;continue;}
    if(ledger&&type&&!['buy','sell'].includes(type)){skipped++;continue;}
    if(!Number.isFinite(profit)){skipped++;continue;}
    const entry=ledger&&['in','entry in','in only'].includes(direction);
    if(ledger&&!entry&&!['out','in/out','inout','out by','outby','entry out'].includes(direction)){skipped++;continue;}
    const net=profit+costs;
    out.push({time,profit:net,close:!entry,symbol:String(row[ix.symbol]??'').trim()||'—',side:type||'—'});
  }
  if(!out.some(t=>t.close))throw Error('No closed trade/deal records could be imported.');
  out.sort((a,b)=>a.time.localeCompare(b.time));
  return {trades:out,skipped,deposit,ledger};
}
export function metrics(records, initial=10000) {
  if(!Number.isFinite(initial)||initial<=0)throw Error('Initial balance must be positive.');
  const trades=[...records].sort((a,b)=>a.time.localeCompare(b.time)),closed=trades.filter(t=>t.close!==false);
  let balance=initial,peak=initial,maxDD=0,maxDDPct=0; const curve=[{t:trades[0]?.time||'',v:initial}],months={},days={},weeks={};
  let wins=0,losses=0,breakeven=0,grossProfit=0,grossLoss=0;
  for(const t of trades){
    balance+=t.profit;peak=Math.max(peak,balance);maxDD=Math.max(maxDD,peak-balance);maxDDPct=Math.max(maxDDPct,100*(peak-balance)/peak);
    curve.push({t:t.time,v:balance}); const day=t.time.slice(0,10),month=day.slice(0,7),d=new Date(day+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)); const week=d.toISOString().slice(0,10);
    for(const [obj,k] of [[days,day],[months,month],[weeks,week]])obj[k]=(obj[k]||0)+t.profit;
    if(t.close!==false){if(t.profit>0){wins++;grossProfit+=t.profit;}else if(t.profit<0){losses++;grossLoss-=t.profit;}else breakeven++;}
  }
  const net=balance-initial;
  return {initial,balance,net,roi:100*net/initial,count:closed.length,wins,losses,breakeven,winRate:closed.length?100*wins/closed.length:0,grossProfit,grossLoss,pf:grossLoss?grossProfit/grossLoss:grossProfit?Infinity:null,maxDD,maxDDPct,curve,months,days,weeks,avg:closed.length?net/closed.length:0};
}
export function positionSize({equity,riskPct,entry,stop,contract,step=0.01,minLot=0.01}) {
  const risk=equity*riskPct/100,dist=Math.abs(entry-stop);
  if(![equity,riskPct,entry,stop,contract,step,minLot].every(Number.isFinite)||equity<=0||riskPct<=0||dist<=0||contract<=0||step<=0||minLot<=0)throw Error('Enter positive balance, risk, contract size and lot step; entry and stop must differ.');
  const raw=risk/(dist*contract), lots=Math.floor((raw+1e-10)/step)*step;
  return {risk,raw,lots:lots+1e-10<minLot?0:Number(lots.toFixed(8)),actual:lots+1e-10<minLot?0:lots*dist*contract,dist};
}
export function ruleCheck(m,{maxTotalPct=10,maxDailyPct=5,consistencyPct=25}={}) {
  const worstDay=Math.max(0,...Object.values(m.days).map(x=>-x));const bestDay=Math.max(0,...Object.values(m.days));
  const dailyPct=100*worstDay/m.initial,totalPct=100*m.maxDD/m.initial,consistency=m.net>0?100*bestDay/m.net:null;
  return {dailyPct,totalPct,consistency,dailyPass:dailyPct<=maxDailyPct,totalPass:totalPct<=maxTotalPct,consistencyPass:consistency!==null&&consistency<=consistencyPct};
}
export function simulate(trades, initial, simulations=500, horizon=100, seed=42) {
  // Sample dated ledger-day net P/L to retain entry costs; fixed cash outcomes, not compounded.
  const values=Object.values(metrics(trades,initial).days); if(!values.length)throw Error('No observations.');
  let state=seed>>>0;const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  let losses=0,drawdowns=[],finals=[],paths=[];
  for(let k=0;k<simulations;k++){
    let b=initial,p=initial,dd=0; const path=[b];
    for(let i=0;i<horizon;i++){b+=values[Math.floor(rand()*values.length)];p=Math.max(p,b);dd=Math.max(dd,100*(p-b)/p);path.push(b);}
    if(b<initial)losses++;drawdowns.push(dd);finals.push(b);if(k<24)paths.push(path);
  }
  const quant=(a,q)=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor((a.length-1)*q)];};
  return {lossProbability:100*losses/simulations,p05:quant(finals,.05),median:quant(finals,.5),p95:quant(finals,.95),dd95:quant(drawdowns,.95),paths};
}
