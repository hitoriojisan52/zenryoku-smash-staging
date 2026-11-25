/** Reuse verified member schedule read + existing LINE B formatter. No send or webhook. */
import {readAppNativeScheduleList} from './schedule-read.mjs';
import {formatLineScheduleReply} from './schedule-line-b.mjs';
import {ScheduleWriteError} from './schedule-add.mjs';
export async function readAppNativeScheduleInquiry(args={}){
 if(!args.body||Object.keys(args.body).length)throw new ScheduleWriteError('invalid_input');
 const {data}=await readAppNativeScheduleList(args);
 return {ok:true,data:{text:formatLineScheduleReply(data.schedules,{now:args.now,legacyLineReply:args.legacyLineReply===true})}};
}
