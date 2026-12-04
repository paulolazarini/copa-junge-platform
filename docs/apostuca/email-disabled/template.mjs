// Local renderer only. No transport, recipients, credentials, worker or integration is provided.
export const deliveryEnabled=false;
export function renderApostucaEmailPreview(kind) {
 const messages={offer:'Você recebeu uma oferta no Apostuca.',counter:'Você recebeu uma contraproposta no Apostuca.',accept:'Os termos foram aceitos no Apostuca.',cancel:'Uma proposta ou acordo foi cancelado no Apostuca.'};
 if(!Object.hasOwn(messages,kind))throw new Error('Tipo de aviso inválido.');
 const message=messages[kind];
 return {subject:'Apostuca: atualização na sua conta',text:`${message}\nEntre na sua conta Copa Junge e consulte seus avisos.\nPrévia local. Envio desativado.`,html:`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Apostuca</title></head><body style="background:#0A0A0F;color:#FFFFFF;font-family:Arial,sans-serif;padding:24px"><main><h1>Apostuca</h1><p>${message}</p><p>Entre na sua conta Copa Junge e consulte seus avisos.</p><p>Prévia local. Envio desativado.</p></main></body></html>`};
}
