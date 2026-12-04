// Presentation only. The server's homologated outcome is the sole source of truth.
export const apostucaAreas=['open','accepted','completed','cancelled','mine','meter','result-admin'];
export function areaFromURL(url){const area=new URL(url).searchParams.get('area');return apostucaAreas.includes(area)?area:'open';}
export function isFinal(proposal,result){return proposal.state==='accepted'&&result?.status==='final';}
export function winnerSide(proposal,result){return isFinal(proposal,result)&&['creator','taker'].includes(result.outcome)&&proposal[result.outcome]?result.outcome:null;}
export function inResultArea(proposal,result,area){
 const final=isFinal(proposal,result),cancelled=proposal.state==='cancelled'||(final&&result.outcome==='cancelled');
 return area==='cancelled'?cancelled:area==='completed'?final&&!cancelled:area==='accepted'?proposal.state==='accepted'&&!final:false;
}
export function finalLabel(result){return ({creator:'Resultado homologado',taker:'Resultado homologado',draw:'Empate · sem vencedor',inconclusive:'Inconclusiva · sem vencedor',cancelled:'Anulada · sem vencedor'})[result?.outcome]||'Resultado homologado · sem vencedor definido';}
