const fmt=n=>Number(n||0).toLocaleString('en-US')

export function summarizeParticipants(authors){
  if(!authors) return {authorCount:0,isGroup:false,members:[],extraCount:0,extraMessages:0,totalMessages:0}
  const entries=authors instanceof Map?[...authors.entries()]:Object.entries(authors)
  const valid=entries.filter(([,count])=>Number(count)>0).sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))
  const authorCount=valid.length
  const totalMessages=valid.reduce((acc,[,c])=>acc+Number(c),0)
  const top=valid.slice(0,6).map(([,count],idx)=>({
    index:idx+1,
    label:'成员 '+String(idx+1).padStart(2,'0'),
    count:Number(count),
    share:totalMessages?Number((100*Number(count)/totalMessages).toFixed(1)):0
  }))
  const rest=valid.slice(6)
  const extraCount=rest.length
  const extraMessages=rest.reduce((acc,[,c])=>acc+Number(c),0)
  return {
    authorCount,
    isGroup:authorCount>=3,
    members:top,
    extraCount,
    extraMessages,
    extraShare:totalMessages?Number((100*extraMessages/totalMessages).toFixed(1)):0,
    totalMessages
  }
}

export const BADGE_CATEGORIES=[
  {key:'all',label:'全部'},
  {key:'speed',label:'回应速度'},
  {key:'flow',label:'破冰延续'},
  {key:'rhythm',label:'昼夜节律'},
  {key:'express',label:'表达情绪'},
  {key:'milestone',label:'陪伴里程'},
  {key:'bond',label:'默契群体'}
]

// 42 distinct badge designs across 6 categories.
export const BADGE_CATALOG=[
  // 1. 回应速度 (7)
  {id:'speed_bolt',category:'speed',kicker:'秒回响应',title:'秒回闪电',glyph:'bolt',rule:'同段换人回复至少 2 次时解锁'},
  {id:'speed_rabbit',category:'speed',kicker:'瞬时接话',title:'疾风回音',glyph:'rabbit',rule:'秒回率达到 40% 且至少 5 次切换'},
  {id:'speed_clock',category:'speed',kicker:'守时回应',title:'准点赴约',glyph:'clock',rule:'平均回复间隔不超过 5 分钟'},
  {id:'speed_stopwatch',category:'speed',kicker:'极速对谈',title:'一呼即应',glyph:'stopwatch',rule:'同段内 1 分钟内回复累计满 20 次'},
  {id:'speed_ripple',category:'speed',kicker:'声声有回',title:'回响涟漪',glyph:'ripple',rule:'同段内换人切换满 50 次'},
  {id:'speed_feather',category:'speed',kicker:'轻盈接梗',title:'默契接龙',glyph:'feather',rule:'同段换人中位数不超过 120 秒'},
  {id:'speed_pulse',category:'speed',kicker:'同频心跳',title:'双向奔赴',glyph:'pulse',rule:'双方秒回率相差不超过 15%'},

  // 2. 破冰延续 (7)
  {id:'flow_spark',category:'flow',kicker:'打破沉默',title:'破冰先锋',glyph:'spark',rule:'沉默超过 24 小时后再次开口'},
  {id:'flow_compass',category:'flow',kicker:'主动开场',title:'对话开场官',glyph:'compass',rule:'选区内形成至少 3 段对话'},
  {id:'flow_flag',category:'flow',kicker:'话题引领',title:'议题领航员',glyph:'flag',rule:'主动开场次数超过 20 段'},
  {id:'flow_anchor',category:'flow',kicker:'暖心收尾',title:'温柔收束',glyph:'anchor',rule:'至少完成 10 次会话收尾'},
  {id:'flow_chain',category:'flow',kicker:'绵长连击',title:'滔滔不绝',glyph:'chain',rule:'单段对话满 30 条消息'},
  {id:'flow_infinity',category:'flow',kicker:'细水长流',title:'百条长谈',glyph:'infinity',rule:'单段对话突破 100 条消息'},
  {id:'flow_wave',category:'flow',kicker:'温柔追问',title:'锲而不舍',glyph:'wave',rule:'未收到回复时温柔补发至少 1 次'},

  // 3. 昼夜节律 (7)
  {id:'rhythm_moon',category:'rhythm',kicker:'深夜陪伴',title:'深夜同路人',glyph:'moon',rule:'23:00–04:59 期间有交流记录'},
  {id:'rhythm_owl',category:'rhythm',kicker:'守夜星辰',title:'猫头鹰电台',glyph:'owl',rule:'深夜消息累计达到 50 条'},
  {id:'rhythm_sun',category:'rhythm',kicker:'晨间问候',title:'早安打卡官',glyph:'sun',rule:'05:00–09:59 期间有交流记录'},
  {id:'rhythm_dawn',category:'rhythm',kicker:'晨光信使',title:'迎光使者',glyph:'dawn',rule:'晨间消息累计达到 50 条'},
  {id:'rhythm_sunset',category:'rhythm',kicker:'黄昏晚霞',title:'日落闲聊',glyph:'sunset',rule:'活跃天数达到 14 天且有昼夜交替'},
  {id:'rhythm_star',category:'rhythm',kicker:'子夜密语',title:'星辰夜话',glyph:'star',rule:'深夜占比超过总消息的 15%'},
  {id:'rhythm_hourglass',category:'rhythm',kicker:'时光沙漏',title:'四季时钟',glyph:'hourglass',rule:'交流跨越至少 3 个不同月份'},

  // 4. 表达情绪 (7)
  {id:'express_mic',category:'express',kicker:'声浪倾诉',title:'语音传书',glyph:'mic',rule:'选区内包含语音消息'},
  {id:'express_camera',category:'express',kicker:'映像分享',title:'快门日记',glyph:'camera',rule:'选区内包含图片消息'},
  {id:'express_smile',category:'express',kicker:'表情派对',title:'表情包达人',glyph:'smile',rule:'动画表情累计达到 10 条'},
  {id:'express_phone',category:'express',kicker:'热线陪伴',title:'热线之星',glyph:'phone',rule:'选区内包含音视频通话记录'},
  {id:'express_letter',category:'express',kicker:'长信笔友',title:'见字如面',glyph:'letter',rule:'纯文本消息累计达到 200 条'},
  {id:'express_bubble',category:'express',kicker:'句句有声',title:'声影交织',glyph:'bubble',rule:'同时拥有文字、图片与语音消息'},
  {id:'express_note',category:'express',kicker:'多元表达',title:'百味日常',glyph:'note',rule:'使用至少 4 种不同消息类型'},

  // 5. 陪伴里程 (7)
  {id:'milestone_ring',category:'milestone',kicker:'日常陪伴',title:'双环相扣',glyph:'ring',rule:'只要开启一段对话即可点亮'},
  {id:'milestone_crown',category:'milestone',kicker:'峰值巅峰',title:'高光之日',glyph:'crown',rule:'单日最高消息数达到 30 条'},
  {id:'milestone_calendar',category:'milestone',kicker:'朝夕相伴',title:'满月记事',glyph:'calendar',rule:'活跃天数累计达到 30 天'},
  {id:'milestone_leaf',category:'milestone',kicker:'四季常青',title:'百日留痕',glyph:'leaf',rule:'活跃天数累计达到 100 天'},
  {id:'milestone_flame',category:'milestone',kicker:'炙热一周',title:'七日不断',glyph:'flame',rule:'最长连续交流满 7 天'},
  {id:'milestone_gem',category:'milestone',kicker:'珍藏千言',title:'千言成册',glyph:'gem',rule:'非系统消息累计达到 1,000 条'},
  {id:'milestone_trophy',category:'milestone',kicker:'长情档案',title:'月度连庄',glyph:'trophy',rule:'最长连续交流满 30 天'},

  // 6. 默契群体 (7)
  {id:'bond_users',category:'bond',kicker:'众声和鸣',title:'圆桌茶话',glyph:'users',rule:'聊天中出现 3 位及以上参与者'},
  {id:'bond_orbit',category:'bond',kicker:'多星共振',title:'星群共鸣',glyph:'orbit',rule:'5 人及以上群聊或累计 500 条交流'},
  {id:'bond_bridge',category:'bond',kicker:'势均力敌',title:'声量平衡',glyph:'bridge',rule:'发出与收到比例处于 35%–65% 之间'},
  {id:'bond_lantern',category:'bond',kicker:'温暖灯火',title:'长明之灯',glyph:'lantern',rule:'首末日跨度累计至少 60 天'},
  {id:'bond_heart',category:'bond',kicker:'心照不宣',title:'默契频率',glyph:'heart',rule:'日均消息达到 15 条以上'},
  {id:'bond_book',category:'bond',kicker:'纸短情长',title:'可编成册',glyph:'book',rule:'同时满足活跃 ≥ 7 天且消息 ≥ 100 条'},
  {id:'bond_bookmark',category:'bond',kicker:'记忆书签',title:'珍藏起页',glyph:'bookmark',rule:'拥有完整语音或通话记录留念'}
]

export function evaluateBadges({rhythmData,habitData,overview,labels={me:'我',other:'收到'},authorCount=2}){
  if(!habitData?.sessions && !overview?.personal) return []
  const isGroup=authorCount>=3
  const me=labels.me||'我'
  const other=isGroup?(labels.other&&labels.other!=='收到'?labels.other:`其他 ${authorCount-1} 人`):(labels.other||'收到')
  const personal=overview?.personal??habitData?.totalMessages??0
  const streak=overview?.streak??0
  const activeDays=overview?.activeDays??0
  const peak=overview?.peak??0
  const outgoing=overview?.outgoing??0
  const unknown=overview?.unknown??0
  const kinds=overview?.kinds instanceof Map?overview.kinds:new Map()
  const voiceCount=overview?.voiceCount??(kinds.get('voice')??0)
  const callCount=overview?.callCount??(kinds.get('voip')??0)
  const imageCount=kinds.get('image')??0
  const emojiCount=kinds.get('emoji')??0
  const textCount=kinds.get('text')??0
  const typeCount=['text','image','voice','emoji','voip','video'].filter(k=>(kinds.get(k)??0)>0).length
  const sessions=habitData?.sessions??0
  const longest=habitData?.longest??0
  const switches=habitData?.switches??0
  const median=habitData?.median??null
  const rate0=habitData?.instantRate?.[0]??0
  const rate1=habitData?.instantRate?.[1]??0
  const ir0=habitData?.instantReplies?.[0]??0
  const ir1=habitData?.instantReplies?.[1]??0
  const rc0=habitData?.replyCounts?.[0]??0
  const rc1=habitData?.replyCounts?.[1]??0
  const avg0=habitData?.replyAvg?.[0]??null
  const avg1=habitData?.replyAvg?.[1]??null
  const ice0=habitData?.icebreakers?.[0]??0
  const ice1=habitData?.icebreakers?.[1]??0
  const iceTot=ice0+ice1
  const fol0=habitData?.followUps?.[0]??0
  const fol1=habitData?.followUps?.[1]??0
  const folTot=fol0+fol1
  const night0=habitData?.nightMessages?.[0]??0
  const night1=habitData?.nightMessages?.[1]??0
  const nightTot=night0+night1
  const morn0=habitData?.morningMessages?.[0]??0
  const morn1=habitData?.morningMessages?.[1]??0
  const mornTot=morn0+morn1
  const monthsCount=habitData?.monthlyInitiators?.length??0
  const spanDays=(overview?.from&&overview?.until)?Math.max(1,Math.round((Date.parse(overview.until)-Date.parse(overview.from))/86400000)+1):activeDays
  const avgPerDay=activeDays?personal/activeDays:0
  const outShare=personal&&!unknown?outgoing/personal:null
  const hasDir=Boolean(habitData?.lastSender)
  const topSide=(a,b)=>a>=b?{who:me,color:'blue',val:a,otherVal:b}:{who:other,color:'rose',val:b,otherVal:a}
  const bestReplySide=rate0>=rate1?{who:me,color:'blue',rate:rate0,count:ir0}:{who:other,color:'rose',rate:rate1,count:ir1}
  const bestAvg=(avg0!=null&&avg1!=null)?(avg0<=avg1?{who:me,color:'blue',val:avg0}:{who:other,color:'rose',val:avg1}):avg0!=null?{who:me,color:'blue',val:avg0}:avg1!=null?{who:other,color:'rose',val:avg1}:null

  const checks={
    speed_bolt:()=>hasDir&&(rc0>=2||rc1>=2)?{winner:bestReplySide.who,metric:`1 分钟内回复 ${bestReplySide.rate}% · ${fmt(bestReplySide.count)} 次`,color:bestReplySide.color}:null,
    speed_rabbit:()=>hasDir&&switches>=5&&bestReplySide.rate>=40?{winner:bestReplySide.who,metric:`秒回率高达 ${bestReplySide.rate}% · 共切换 ${fmt(switches)} 次`,color:bestReplySide.color}:null,
    speed_clock:()=>bestAvg&&bestAvg.val<=300?{winner:bestAvg.who,metric:`平均回复间隔约 ${bestAvg.val} 秒`,color:bestAvg.color}:null,
    speed_stopwatch:()=>hasDir&&(ir0+ir1)>=20?{winner:ir0>=ir1?me:other,metric:`累计瞬时接话 ${fmt(ir0+ir1)} 次`,color:ir0>=ir1?'blue':'rose'}:null,
    speed_ripple:()=>switches>=50?{winner:'',metric:`同段换人交流累计 ${fmt(switches)} 次`,color:'ink'}:null,
    speed_feather:()=>median!=null&&median<=120&&switches>=3?{winner:'',metric:`换人间隔中位数仅 ${fmt(median)} 秒`,color:'ink'}:null,
    speed_pulse:()=>hasDir&&rc0>=3&&rc1>=3&&Math.abs(rate0-rate1)<=15?{winner:'',metric:`秒回率 ${me} ${rate0}% / ${other} ${rate1}%`,color:'ink'}:null,

    flow_spark:()=>{
      if(hasDir&&iceTot>0){const t=topSide(ice0,ice1);return {winner:t.who,metric:`沉默 24 小时后先开口 ${fmt(t.val)} 次`,color:t.color}}
      return null
    },
    flow_compass:()=>{
      if(sessions>=3&&habitData?.sentFirst!==null){const pFirst=sessions-habitData.sentFirst;const t=topSide(habitData.sentFirst,pFirst);return {winner:t.who,metric:`共主动发起 ${fmt(t.val)} / ${fmt(sessions)} 段对话`,color:t.color}}
      return sessions>=3?{winner:'',metric:`选区内共开启 ${fmt(sessions)} 段对话`,color:'ink'}:null
    },
    flow_flag:()=>sessions>=20?{winner:'',metric:`累计发起 ${fmt(sessions)} 段独立对话`,color:'ink'}:null,
    flow_anchor:()=>{
      if(!hasDir) return null
      const l0=habitData.lastSender[0],l1=habitData.lastSender[1]
      if(l0+l1<10) return null
      const t=topSide(l0,l1)
      return {winner:t.who,metric:`温柔收尾 ${fmt(t.val)} 次（共 ${fmt(l0+l1)} 段）`,color:t.color}
    },
    flow_chain:()=>longest>=30?{winner:'',metric:`单段连续聊了 ${fmt(longest)} 条消息`,color:'ink'}:null,
    flow_infinity:()=>longest>=100?{winner:'',metric:`最长单段突破 ${fmt(longest)} 条`,color:'ink'}:null,
    flow_wave:()=>{
      if(!hasDir||folTot<=0) return null
      const t=topSide(fol0,fol1)
      return {winner:t.who,metric:`温柔补发 ${fmt(folTot)} 次 · ${t.who} 居多`,color:t.color}
    },

    rhythm_moon:()=>hasDir&&nightTot>0?{winner:'',metric:`23:00–04:59 共 ${fmt(nightTot)} 条 · ${me} ${fmt(night0)} / ${other} ${fmt(night1)}`,color:'ink'}:null,
    rhythm_owl:()=>hasDir&&nightTot>=50?{winner:night0>=night1?me:other,metric:`深夜交流累计 ${fmt(nightTot)} 条`,color:night0>=night1?'blue':'rose'}:null,
    rhythm_sun:()=>{
      if(!hasDir||mornTot<=0) return null
      const t=topSide(morn0,morn1)
      return {winner:t.who,metric:`05:00–09:59 发出 ${fmt(mornTot)} 条晨间问候`,color:t.color}
    },
    rhythm_dawn:()=>hasDir&&mornTot>=50?{winner:morn0>=morn1?me:other,metric:`晨间消息累计 ${fmt(mornTot)} 条`,color:morn0>=morn1?'blue':'rose'}:null,
    rhythm_sunset:()=>activeDays>=14&&nightTot>0&&mornTot>0?{winner:'',metric:`${fmt(activeDays)} 个活跃日里昼夜均有陪伴`,color:'ink'}:null,
    rhythm_star:()=>hasDir&&personal>=20&&nightTot/personal>=0.15?{winner:'',metric:`深夜消息占比 ${(100*nightTot/personal).toFixed(1)}%`,color:'ink'}:null,
    rhythm_hourglass:()=>monthsCount>=3?{winner:'',metric:`对话记录跨越 ${fmt(monthsCount)} 个月份`,color:'ink'}:null,

    express_mic:()=>voiceCount>0?{winner:'',metric:`选区内共留下 ${fmt(voiceCount)} 条语音`,color:'blue'}:null,
    express_camera:()=>imageCount>0?{winner:'',metric:`选区内共分享 ${fmt(imageCount)} 张图片`,color:'rose'}:null,
    express_smile:()=>emojiCount>=10?{winner:'',metric:`动画表情累计发送 ${fmt(emojiCount)} 次`,color:'rose'}:null,
    express_phone:()=>callCount>0?{winner:'',metric:`选区内有 ${fmt(callCount)} 条通话记录`,color:'blue'}:null,
    express_letter:()=>textCount>=200?{winner:'',metric:`纯文本消息累计 ${fmt(textCount)} 条`,color:'ink'}:null,
    express_bubble:()=>textCount>0&&imageCount>0&&voiceCount>0?{winner:'',metric:`文字 ${fmt(textCount)} · 图片 ${fmt(imageCount)} · 语音 ${fmt(voiceCount)}`,color:'ink'}:null,
    express_note:()=>typeCount>=4?{winner:'',metric:`共使用了 ${typeCount} 种不同消息形式`,color:'ink'}:null,

    milestone_ring:()=>personal>0?{winner:'',metric:`已记录 ${fmt(personal)} 条非系统消息`,color:'ink'}:null,
    milestone_crown:()=>peak>=30?{winner:'',metric:`单日最高纪录 ${fmt(peak)} 条消息`,color:'rose'}:null,
    milestone_calendar:()=>activeDays>=30?{winner:'',metric:`累计活跃 ${fmt(activeDays)} 天`,color:'blue'}:null,
    milestone_leaf:()=>activeDays>=100?{winner:'',metric:`累计活跃突破 ${fmt(activeDays)} 天`,color:'blue'}:null,
    milestone_flame:()=>streak>=7?{winner:'',metric:`最长连续打卡 ${fmt(streak)} 天`,color:'rose'}:null,
    milestone_gem:()=>personal>=1000?{winner:'',metric:`非系统消息已达 ${fmt(personal)} 条`,color:'ink'}:null,
    milestone_trophy:()=>streak>=30?{winner:'',metric:`最长连续交流 ${fmt(streak)} 天`,color:'ink'}:null,

    bond_users:()=>isGroup?{winner:'',metric:`检测到 ${authorCount} 位参与者共同发言`,color:'blue'}:null,
    bond_orbit:()=>(authorCount>=5||personal>=500)?{winner:'',metric:authorCount>=5?`${authorCount} 人群聊热闹共振`:`已累计 ${fmt(personal)} 条往来记录`,color:'rose'}:null,
    bond_bridge:()=>outShare!=null&&personal>=10&&outShare>=0.35&&outShare<=0.65?{winner:'',metric:`双方占比 ${(outShare*100).toFixed(1)}% / ${((1-outShare)*100).toFixed(1)}%`,color:'ink'}:null,
    bond_lantern:()=>spanDays>=60?{winner:'',metric:`选区跨度达 ${fmt(spanDays)} 个自然日`,color:'ink'}:null,
    bond_heart:()=>avgPerDay>=15&&activeDays>=3?{winner:'',metric:`活跃日平均每天 ${avgPerDay.toFixed(1)} 条`,color:'rose'}:null,
    bond_book:()=>activeDays>=7&&personal>=100?{winner:'',metric:`${fmt(activeDays)} 天 · ${fmt(personal)} 条，足够印成小册`,color:'blue'}:null,
    bond_bookmark:()=>(voiceCount>0||callCount>0)?{winner:'',metric:`留存 ${fmt(voiceCount)} 条语音与 ${fmt(callCount)} 次通话`,color:'ink'}:null
  }

  return BADGE_CATALOG.map(def=>{
    const hit=checks[def.id]?.()??null
    return {
      ...def,
      unlocked:Boolean(hit),
      displayTitle:hit?.winner?`${def.title} · ${hit.winner}`:def.title,
      metric:hit?hit.metric:def.rule,
      color:hit?hit.color:'ink'
    }
  })
}

const ns='http://www.w3.org/2000/svg'
function makeEl(doc,tag,attrs={}){
  const el=doc.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v))
  return el
}

const GLYPH_PATHS={
  bolt:[['polyline',{points:'20,9 13,19 18,19 16,27 23,17 18,17 20,9'}]],
  rabbit:[['path',{d:'M13 18 L11 10 L16 14 M23 18 L25 10 L20 14'}],['circle',{cx:18,cy:20,r:6}]],
  clock:[['circle',{cx:18,cy:18,r:8}],['polyline',{points:'18,13 18,18 22,20'}]],
  stopwatch:[['circle',{cx:18,cy:19,r:7}],['line',{x1:15,y1:9,x2:21,y2:9}],['line',{x1:18,y1:9,x2:18,y2:12}],['line',{x1:18,y1:19,x2:21.5,y2:16}]],
  ripple:[['circle',{cx:18,cy:18,r:3}],['circle',{cx:18,cy:18,r:6.2,opacity:0.75}],['circle',{cx:18,cy:18,r:9.2,opacity:0.45}]],
  feather:[['path',{d:'M25 11 C19 11 13 17 11 25 C19 23 25 17 25 11 Z'}],['line',{x1:11,y1:25,x2:21,y2:15}]],
  pulse:[['polyline',{points:'9,18 14,18 16,12 19,24 22,15 24,18 27,18'}]],
  spark:[['path',{d:'M18 9 L20 16 L27 18 L20 20 L18 27 L16 20 L9 18 L16 16 Z'}]],
  compass:[['circle',{cx:18,cy:18,r:8}],['polygon',{points:'18,12 21,18 18,24 15,18'}]],
  flag:[['line',{x1:13,y1:26,x2:13,y2:10}],['path',{d:'M13 10 L24 13 L13 18'}]],
  anchor:[['circle',{cx:18,cy:12,r:2.2}],['line',{x1:18,y1:14.2,x2:18,y2:25}],['line',{x1:13,y1:17,x2:23,y2:17}],['path',{d:'M11.5 21 A6.5 6.5 0 0 0 24.5 21'}]],
  chain:[['rect',{x:11,y:15,width:8,height:6,rx:3}],['rect',{x:17,y:15,width:8,height:6,rx:3}]],
  infinity:[['path',{d:'M10 18 C10 14.5 14 14.5 18 18 C22 21.5 26 21.5 26 18 C26 14.5 22 14.5 18 18 C14 21.5 10 21.5 10 18 Z'}]],
  wave:[['path',{d:'M10 18 Q14 13 18 18 T26 18'}],['path',{d:'M12 22 Q15 19 18 22 T24 22',opacity:0.65}]],
  moon:[['path',{d:'M21 11.5 A7 7 0 1 0 24.5 22.5 A5.5 5.5 0 1 1 21 11.5 Z'}]],
  owl:[['circle',{cx:14.5,cy:17,r:3}],['circle',{cx:21.5,cy:17,r:3}],['circle',{cx:14.5,cy:17,r:0.8}],['circle',{cx:21.5,cy:17,r:0.8}],['path',{d:'M18 19 L16.5 22 L19.5 22 Z'}],['path',{d:'M11 13 L14 14.5 M25 13 L22 14.5'}]],
  sun:[['circle',{cx:18,cy:18,r:4.2}],['line',{x1:18,y1:9,x2:18,y2:11.6}],['line',{x1:18,y1:24.4,x2:18,y2:27}],['line',{x1:9,y1:18,x2:11.6,y2:18}],['line',{x1:24.4,y1:18,x2:27,y2:18}],['line',{x1:11.6,y1:11.6,x2:13.4,y2:13.4}],['line',{x1:22.6,y1:22.6,x2:24.4,y2:24.4}],['line',{x1:24.4,y1:11.6,x2:22.6,y2:13.4}],['line',{x1:13.4,y1:22.6,x2:11.6,y2:24.4}]],
  dawn:[['line',{x1:10,y1:22,x2:26,y2:22}],['path',{d:'M12 22 A6 6 0 0 1 24 22'}],['line',{x1:18,y1:11,x2:18,y2:13.5}],['line',{x1:12.5,y1:14,x2:14.2,y2:15.7}],['line',{x1:23.5,y1:14,x2:21.8,y2:15.7}]],
  sunset:[['line',{x1:9,y1:21,x2:27,y2:21}],['line',{x1:12,y1:24.5,x2:24,y2:24.5,opacity:0.6}],['path',{d:'M13 21 A5 5 0 0 1 23 21'}]],
  star:[['polygon',{points:'18,10 20.4,15.4 26.2,16 21.8,19.8 23.1,25.6 18,22.5 12.9,25.6 14.2,19.8 9.8,16 15.6,15.4'}]],
  hourglass:[['line',{x1:12,y1:11,x2:24,y2:11}],['line',{x1:12,y1:25,x2:24,y2:25}],['path',{d:'M13.5 11 L18 18 L13.5 25 M22.5 11 L18 18 L22.5 25'}]],
  mic:[['rect',{x:15,y:10,width:6,height:10,rx:3}],['path',{d:'M12 18 A6 6 0 0 0 24 18'}],['line',{x1:18,y1:24,x2:18,y2:26.5}]],
  camera:[['rect',{x:10,y:14,width:16,height:11,rx:2}],['path',{d:'M14 14 L15.5 11.5 L20.5 11.5 L22 14'}],['circle',{cx:18,cy:19.5,r:3}]],
  smile:[['circle',{cx:18,cy:18,r:8}],['circle',{cx:15.2,cy:16,r:0.9}],['circle',{cx:20.8,cy:16,r:0.9}],['path',{d:'M14.5 20.5 Q18 23.5 21.5 20.5'}]],
  phone:[['path',{d:'M13.5 11.5 L16 14 L14.5 16.5 C15.8 18.8 17.2 20.2 19.5 21.5 L22 20 L24.5 22.5 L22.5 24.5 C19 25 11 17 11.5 13.5 Z'}]],
  letter:[['rect',{x:10,y:12.5,width:16,height:11,rx:1.5}],['polyline',{points:'10,13.5 18,19.5 26,13.5'}]],
  bubble:[['path',{d:'M11 12.5 H25 A1.5 1.5 0 0 1 26.5 14 V21.5 A1.5 1.5 0 0 1 25 23 H17 L13 26 V23 H11 A1.5 1.5 0 0 1 9.5 21.5 V14 A1.5 1.5 0 0 1 11 12.5 Z'}],['line',{x1:14,y1:16.5,x2:22,y2:16.5}],['line',{x1:14,y1:19.5,x2:19.5,y2:19.5}]],
  note:[['path',{d:'M14 23 V12.5 L23 11 V21'}],['circle',{cx:12.5,cy:23,r:1.8}],['circle',{cx:21.5,cy:21,r:1.8}]],
  ring:[['circle',{cx:15.5,cy:18,r:5.2}],['circle',{cx:20.5,cy:18,r:5.2}]],
  crown:[['path',{d:'M10.5 23 L12 13 L16.5 17.5 L18 11.5 L19.5 17.5 L24 13 L25.5 23 Z'}],['line',{x1:10.5,y1:25.2,x2:25.5,y2:25.2}]],
  calendar:[['rect',{x:10.5,y:12.5,width:15,height:13,rx:1.8}],['line',{x1:10.5,y1:16.5,x2:25.5,y2:16.5}],['line',{x1:14.5,y1:10.5,x2:14.5,y2:13.5}],['line',{x1:21.5,y1:10.5,x2:21.5,y2:13.5}]],
  leaf:[['path',{d:'M12 24 C12 15 19 11 25 11 C25 17 21 24 12 24 Z'}],['line',{x1:12,y1:24,x2:21,y2:15}]],
  flame:[['path',{d:'M18 10 C22 14.5 24 17.5 24 20.5 A6 6 0 0 1 12 20.5 C12 17.5 14 15.2 15.5 13.5 C15.8 15.5 17 16 17.5 14.2 Z'}]],
  gem:[['polygon',{points:'13,12 23,12 26,17 18,26 10,17'}],['line',{x1:10,y1:17,x2:26,y2:17}],['polyline',{points:'13,12 18,26 23,12'}]],
  trophy:[['path',{d:'M13 11 H23 V16 A5 5 0 0 1 13 16 Z'}],['line',{x1:18,y1:21,x2:18,y2:25}],['line',{x1:14,y1:25,x2:22,y2:25}],['path',{d:'M13 13 H10.5 A2.5 2.5 0 0 0 13 16 M23 13 H25.5 A2.5 2.5 0 0 1 23 16'}]],
  users:[['circle',{cx:18,cy:14.5,r:2.6}],['circle',{cx:12.5,cy:16,r:2.1}],['circle',{cx:23.5,cy:16,r:2.1}],['path',{d:'M13.5 24 C13.5 20.5 22.5 20.5 22.5 24'}],['path',{d:'M9.2 23.5 C9.2 21.2 12.2 20.6 13.5 21.2 M26.8 23.5 C26.8 21.2 23.8 20.6 22.5 21.2'}]],
  orbit:[['circle',{cx:18,cy:18,r:2.6}],['ellipse',{cx:18,cy:18,rx:9.5,ry:4.2,transform:'rotate(-28 18 18)'}],['ellipse',{cx:18,cy:18,rx:9.5,ry:4.2,transform:'rotate(28 18 18)'}]],
  bridge:[['line',{x1:9.5,y1:22,x2:26.5,y2:22}],['path',{d:'M11 22 A7 7 0 0 1 25 22'}],['line',{x1:14,y1:17.2,x2:14,y2:22}],['line',{x1:18,y1:15,x2:18,y2:22}],['line',{x1:22,y1:17.2,x2:22,y2:22}]],
  lantern:[['rect',{x:13.5,y:13,width:9,height:10,rx:3.5}],['line',{x1:15,y1:10.5,x2:21,y2:10.5}],['line',{x1:15,y1:25.5,x2:21,y2:25.5}],['line',{x1:18,y1:13,x2:18,y2:23}]],
  heart:[['path',{d:'M18 25 C11 20.5 10 15.5 12.8 13 C15 11.2 17.2 12.8 18 14.5 C18.8 12.8 21 11.2 23.2 13 C26 15.5 25 20.5 18 25 Z'}]],
  book:[['path',{d:'M18 13 C15.8 11.5 12.2 11.5 10 12.8 V24 C12.2 22.8 15.8 22.8 18 24.2 C20.2 22.8 23.8 22.8 26 24 V12.8 C23.8 11.5 20.2 11.5 18 13 Z'}],['line',{x1:18,y1:13,x2:18,y2:24.2}]],
  bookmark:[['path',{d:'M13 10.5 H23 V25.5 L18 21.5 L13 25.5 Z'}]]
}

export function getGlyphSpecs(glyph){
  return GLYPH_PATHS[glyph]??GLYPH_PATHS.ring
}

export function renderBadgeGlyphSVG(glyph,color,size=38){
  const doc=document
  const svg=makeEl(doc,'svg',{viewBox:'0 0 36 36',width:size,height:size,'aria-hidden':'true'})
  svg.append(makeEl(doc,'circle',{cx:18,cy:18,r:16,fill:'none',stroke:color,'stroke-width':1.35,opacity:0.48}))
  svg.append(makeEl(doc,'circle',{cx:18,cy:18,r:12.4,fill:'none',stroke:color,'stroke-width':0.85,opacity:0.24}))
  for(const [tag,attrs] of getGlyphSpecs(glyph)){
    svg.append(makeEl(doc,tag,{fill:'none',stroke:color,'stroke-width':1.45,'stroke-linecap':'round','stroke-linejoin':'round',...attrs}))
  }
  return svg
}
