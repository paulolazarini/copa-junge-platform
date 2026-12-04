// Single-flight, visibility aware polling. Epochs isolate account changes and late responses.
export function createNotificationPoller({identity,visible,fetchInbox,onData,onError=()=>{},onReset=()=>{},schedule=setTimeout,cancel=clearTimeout,random=Math.random,interval=15000}) {
 let epoch=0,actor=null,timer=null,running=false,failures=0,stopped=false;
 function clear(){if(timer!==null)cancel(timer);timer=null;}
 function reset(){epoch++;actor=identity();failures=0;running=false;clear();onReset();}
 async function tick(){
  if(stopped)return;
  if(identity()!==actor)reset();
  clear();
  if(!actor||!visible()||running)return;
  const version=epoch,owner=actor;running=true;
  try{const data=await fetchInbox();if(version!==epoch||identity()!==owner||stopped)return;failures=0;onData(data);}
  catch{if(version!==epoch||identity()!==owner||stopped)return;failures++;onError();}
  finally{if(version===epoch&&!stopped){running=false;if(actor&&visible())timer=schedule(tick,Math.min(120000,interval*2**Math.min(failures,3))*(1+random()*0.15));}}
 }
 return {refresh:tick,accountChanged(){reset();return tick();},visibilityChanged(){clear();if(visible())return tick();},stop(){stopped=true;epoch++;clear();}};
}
