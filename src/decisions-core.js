export const CATEGORY_LABELS={
  affection:'温暖表达',
  daily_life:'日常烟火',
  milestone:'重要时刻',
  humor_banter:'幽默斗嘴',
  comfort_support:'安慰陪伴',
  other:'其他琐事'
}

export const SCORE_CRITERIA=[
  'Routine logistics: mundane coordination, single-word filler, or fleeting acknowledgement with little archival value.',
  'Casual everyday warmth: friendly daily check-in showing familiarity but ordinary routine.',
  'Meaningful connection: sincere affection, inside joke, shared laughter, or thoughtful emotional care.',
  'Keepsake highlight: deeply memorable milestone, tender confession, promise, or cherished shared story.'
]

export function sanitizeDecisionItems(rawItems){
  if(!Array.isArray(rawItems)||!rawItems.length) throw Error('INVALID_ITEMS')
  if(rawItems.length>20) throw Error('TOO_MANY_ITEMS')
  return rawItems.map((item,idx)=>{
    const text=typeof item?.text==='string'?item.text.trim().slice(0,1200):''
    if(!text) throw Error('EMPTY_ITEM_TEXT')
    const id=typeof item?.id==='string'&&item.id.trim()?item.id.trim().slice(0,48):String(idx)
    const meta=typeof item?.meta==='string'?item.meta.trim().slice(0,120):''
    return {idx,id,meta,text}
  })
}

export function buildDecisionRequest(items,mode='custom'){
  const questions={}
  for(const item of items){
    const tag=`Item #${item.idx+1} (id="${item.id}"${item.meta?`, meta="${item.meta}"`:''})`
    questions[`q_${item.idx}_keep`]={
      type:'noul',
      instructions:`Evaluate ${tag} in the JSON array: Should this chat snippet be kept as a highlight in a personal commemorative relationship journal?`,
      criteria:{
        true_description:'Expresses care, humor, shared daily affection, a milestone, emotional support, or a story worth remembering.',
        false_description:'Routine logistics, fleeting filler, or lacks memorable personal context.'
      }
    }
    questions[`q_${item.idx}_cat`]={
      type:'choice',
      instructions:`Evaluate ${tag} in the JSON array: Which single memory category best fits this chat snippet?`,
      criteria:{
        affection:'Direct expressions of love, care, missing someone, or heartfelt affirmation.',
        daily_life:'Shared meals, commuting, weather, or cozy everyday routines.',
        milestone:'Anniversaries, birthdays, trips, big achievements, or turning points.',
        humor_banter:'Jokes, playful teasing, memes, or lighthearted laughter.',
        comfort_support:'Encouragement, late-night listening, reassurance, or care when tired/unwell.',
        other:'Practical logistics, short acknowledgements, or messages outside the categories above.'
      }
    }
    questions[`q_${item.idx}_score`]={
      type:'score',
      instructions:`Evaluate ${tag} in the JSON array: Rate its commemorative value and emotional resonance on the 4-level rubric.`,
      criteria:SCORE_CRITERIA
    }
    questions[`q_${item.idx}_caution`]={
      type:'noul',
      instructions:`Evaluate ${tag} in the JSON array: Does the text contain negation, sarcasm, playful reversal, or sensitive tone that benefits from reading surrounding context before quoting?`,
      criteria:{
        true_description:'Contains irony, negation (like playfully refusing), mild complaint, or tone that needs context.',
        false_description:'Straightforward, clear, and safe to read standalone.'
      }
    }
  }
  return {
    model:'gemini-decision-1',
    input:[{
      type:'text',
      text:JSON.stringify({mode,items:items.map(({idx,id,meta,text})=>({index:idx+1,id,meta,text}))})
    }],
    questions
  }
}

export function parseDecisionAnswers(items,response){
  const answers=response?.answers
  if(!answers || typeof answers!=='object') return null
  return items.map(item=>{
    const keepAns=answers[`q_${item.idx}_keep`]
    const catAns=answers[`q_${item.idx}_cat`]
    const scoreAns=answers[`q_${item.idx}_score`]
    const cautionAns=answers[`q_${item.idx}_caution`]

    const keepProb=keepAns?.type==='noul'?Number(keepAns.noul):null
    const keepConfidence=keepAns?.type==='noul'?Number(keepAns.confidence):null

    const catRaw=catAns?.type==='choice'?catAns.choice:'other'
    const catConfidence=catAns?.type==='choice'?Number(catAns.confidence):null
    const category=catConfidence!==null && catConfidence>=0.45 && CATEGORY_LABELS[catRaw]?catRaw:'other'

    const scoreVal=scoreAns?.type==='score'?Number(scoreAns.score):null
    const scoreConfidence=scoreAns?.type==='score'?Number(scoreAns.confidence):null
    const topLevelIdx=scoreAns?.type==='score'&&scoreAns.probabilities
      ?Object.entries(scoreAns.probabilities).sort(([,a],[,b])=>b-a)[0]?.[0]
      :undefined
    const topLevelLabel=topLevelIdx!==undefined&&scoreAns?.legend?scoreAns.legend[topLevelIdx]:undefined

    const cautionProb=cautionAns?.type==='noul'?Number(cautionAns.noul):null

    return {
      id:item.id,
      idx:item.idx,
      keepProbability:keepProb,
      keepConfidence,
      recommendKeep:keepProb!==null?keepProb>0.6:false,
      category,
      categoryLabel:CATEGORY_LABELS[category]||CATEGORY_LABELS.other,
      categoryConfidence:catConfidence,
      score:scoreVal,
      maxScore:SCORE_CRITERIA.length-1,
      normalizedScore:scoreVal!==null?Number((scoreVal/(SCORE_CRITERIA.length-1)).toFixed(3)):null,
      scoreConfidence,
      topLevelLabel,
      cautionProbability:cautionProb,
      needsContextReview:cautionProb!==null?cautionProb>0.65:false
    }
  })
}
