const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const privateLabels={result_proposed:'Um resultado da Apostuca aguarda sua confirmação.',result_disputed:'Um resultado da Apostuca foi contestado.',result_confirmed:'Um resultado da Apostuca foi confirmado.',result_adjudicated:'O Admin decidiu um resultado contestado da Apostuca.',invite:'Você recebeu um convite exclusivo para a Apostuca.',invite_declined:'Seu convite da Apostuca foi recusado.',offer:'Você recebeu uma oferta.',counter:'Você recebeu uma contraproposta.',accept:'Os termos foram aceitos.',cancel:'Uma proposta ou acordo foi cancelado.'};
export function notificationPresentation(item) {
 if(!uuid.test(item?.id)||!Number.isFinite(Date.parse(item.created_at)))return null;
 if((!item.source||item.source==='apostuca')&&Object.hasOwn(privateLabels,item.kind)&&uuid.test(item.proposal_id)){
  const key=item.source?`apostuca:${item.id}`:item.id;
  if(item.key&&item.key!==key)return null;
  return{key,label:privateLabels[item.kind],href:`/apostuca?area=mine&season=COPA_JUNGE_7&proposal=${encodeURIComponent(item.proposal_id)}`};
 }
 if(item.source!=='portal'||item.key!==`portal:${item.id}`)return null;
 if(item.kind==='fantasy_market_open'&&item.season==='CJ7'&&item.phase==='market'&&Number.isInteger(item.round_number)&&item.round_number>=1&&item.round_number<=7)
  return{key:item.key,label:`O mercado da Pastola foi aberto para a rodada ${item.round_number}.`,href:'/fantasy?season=COPA_JUNGE_7'};
 if(item.kind==='pickem_playoffs_open'&&item.season==='COPA_JUNGE_7'&&item.phase==='playoffs')
  return{key:item.key,label:'Os Pick’ems dos playoffs foram abertos.',href:'/?tab=pickem&season=COPA_JUNGE_7'};
 return null;
}
