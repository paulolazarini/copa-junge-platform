// A callback belongs to one DOM instance, never to a later page with the same IDs.
export function createFantasyMount(doc) {
  const root=doc.getElementById('fantasy-main'),cleanup=[];
  let disposed=false;
  function dispose(){if(disposed)return;disposed=true;for(const fn of cleanup.splice(0))fn();}
  function alive(){if(!disposed&&root?.isConnected&&doc.getElementById('fantasy-main')===root)return true;dispose();return false;}
  function on(target,type,handler,options){
    const guarded=event=>{if(alive())return handler(event);};
    target.addEventListener(type,guarded,options);cleanup.push(()=>target.removeEventListener(type,guarded,options));
  }
  function interval(handler,delay){const timer=setInterval(()=>{if(alive())handler();},delay);cleanup.push(()=>clearInterval(timer));return timer;}
  if(root){
    const Observer=doc.defaultView?.MutationObserver;
    if(Observer){const observer=new Observer(alive);observer.observe(doc.documentElement,{childList:true,subtree:true});cleanup.push(()=>observer.disconnect());}
    on(globalThis,'pagehide',event=>{if(!event.persisted)dispose();});
  }
  return {alive,on,interval,dispose,onDispose:fn=>cleanup.push(fn)};
}
