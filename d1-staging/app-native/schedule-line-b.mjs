/**
 * LINE rich-menu B schedule reply, using only verified app-native schedule data.
 * No participant identity, internal ID, version, audit or token is serialized.
 * This is an isolated formatter; the LINE webhook/Worker is NOT modified.
 */
const dateOk = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v+'T00:00:00Z')) &&
  new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const timeOk = v => typeof v==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const dayNames=['日','月','火','水','木','金','土'];
const clean = (s,max) => typeof s==='string' && s.length<=max &&
  !/[\u0000-\u001f\u007f]/.test(s);
const deny=()=>{throw new Error('schedule_reply_unavailable');};
/** Result is a LINE text message or null for an empty future schedule. */
export function formatLineScheduleReply(schedules,{now=new Date(),maxLength=4900,legacyLineReply=false}={}) {
  if(!Array.isArray(schedules)||schedules.length>120 ||
     !(now instanceof Date)||!Number.isFinite(now.getTime())||
     !Number.isSafeInteger(maxLength)||maxLength<100||maxLength>4900)deny();
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',
    year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const seen=new Set();
  const records=schedules.map(x=>{
    if(!x||typeof x!=='object'||Array.isArray(x)||!dateOk(x.date)||
       x.date<today||seen.has(x.date)||!timeOk(x.startTime)||
       !timeOk(x.endTime)||x.startTime>=x.endTime||
       !clean(x.place,100)||!x.place.trim()||
       typeof x.enabled!=='boolean')deny();
    seen.add(x.date);
    return {date:x.date,startTime:x.startTime,endTime:x.endTime,
      place:x.place,enabled:x.enabled,remark:legacyLineReply?(typeof x.remark==='string'&&x.remark.length<=200?x.remark.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim():deny()):''};
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));
  if(records.length===0)return '現在、未開催の練習日程はありません。';
  const lines=legacyLineReply?['【練習日程一覧】']:[];
  let month='';
  for(const x of records){
    const m=x.date.slice(0,7);
    if(m!==month){
      if(month||!legacyLineReply&&lines.length)lines.push('');
      lines.push('■'+m.slice(0,4)+'年'+m.slice(5)+'月');
      month=m;
    }
    const d=new Date(x.date+'T00:00:00Z');
    if(legacyLineReply){
      lines.push('', '📅 '+x.date.replace(/-/g,'/')+'('+dayNames[d.getUTCDay()]+')'+(x.enabled?' 【受付中】':''),
        '🕒 '+x.startTime.replace(/^0/,'')+'-'+x.endTime.replace(/^0/,''),'📍 '+x.place);
      if(x.remark)lines.push('📝 '+x.remark);
    }else{
      const label=Number(x.date.slice(8))+'日（'+dayNames[d.getUTCDay()]+'）';
      lines.push(label+' '+x.startTime+'～'+x.endTime);
      lines.push(x.place+(x.enabled?'':' 【受付前】'));
    }
  }
  const result=lines.join('\n');
  // Do not truncate mid-date or return misleading partial schedules.
  if(result.length>maxLength)deny();
  return result;
}
