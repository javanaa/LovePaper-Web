/**
 * Channel-scoped async request dispatcher for Web Worker queries.
 * - Requests on different lanes run concurrently without cancelling each other.
 * - A newer request on the same lane supersedes any older pending request on that lane.
 * - Cancelling one lane never drops unrelated lanes (e.g. closing search won't kill Wrapped or Annual Poster).
 */
export function createLaneDispatcher(){
  let nextId=0
  const pending=new Map() // id -> {lane, onSuccess, onFailure}
  const latestByLane=new Map() // lane -> id

  function issue(lane,onSuccess,onFailure){
    const id=++nextId
    const prevId=latestByLane.get(lane)
    if(prevId!==undefined) pending.delete(prevId)
    latestByLane.set(lane,id)
    pending.set(id,{lane,onSuccess,onFailure})
    return id
  }

  function resolve(id,result){
    const entry=pending.get(id)
    if(!entry) return false
    pending.delete(id)
    if(latestByLane.get(entry.lane)===id) latestByLane.delete(entry.lane)
    entry.onSuccess?.(result)
    return true
  }

  function reject(id,reason){
    const entry=pending.get(id)
    if(!entry) return false
    pending.delete(id)
    if(latestByLane.get(entry.lane)===id) latestByLane.delete(entry.lane)
    entry.onFailure?.(reason)
    return true
  }

  function cancelLane(lane,{notify=false,reason='cancelled'}={}){
    const id=latestByLane.get(lane)
    if(id===undefined) return false
    latestByLane.delete(lane)
    const entry=pending.get(id)
    pending.delete(id)
    if(notify) entry?.onFailure?.(reason)
    return Boolean(entry)
  }

  function cancelPrefix(prefix,opts){
    const lanes=[...latestByLane.keys()].filter(l=>l.startsWith(prefix))
    let count=0
    for(const lane of lanes) if(cancelLane(lane,opts)) count++
    return count
  }

  function cancelAll({notify=false,reason='reset'}={}){
    const entries=[...pending.values()]
    pending.clear()
    latestByLane.clear()
    if(notify){
      for(const entry of entries) entry.onFailure?.(reason)
    }
    return entries.length
  }

  function hasPending(lane){
    return lane===undefined?pending.size>0:latestByLane.has(lane)
  }

  function size(){
    return pending.size
  }

  return {issue,resolve,reject,cancelLane,cancelPrefix,cancelAll,hasPending,size}
}
