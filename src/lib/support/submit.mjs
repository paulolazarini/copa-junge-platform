// Suporte · fluxo de envio (port de modules/support.js). Mesma Edge Function `support-ticket`
// (ações create → verify/upload → complete) via services/support.js, injetado em `deps`.
export function makeCapability(cryptoImpl = globalThis.crypto) {
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * files: [{file, slotId?}] (mutado com slotId como no legado). onStatus(msg).
 * deps: {supportRequest, uploadSupportFile}. Retorna o recibo de `complete` (ou de `create`, se já existir ticket).
 */
export async function submitSupport({payload, capability, files, deps, onStatus = () => {}}) {
  let activeFileName = '';
  try {
    onStatus('Preparando o envio…');
    const reservation = await deps.supportRequest('create', payload, capability);
    if (reservation.ticket_id) return reservation;
    const slots = reservation.slots || [];
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      if (files[i]) files[i].slotId = slot.slot_id;
      if (slot.verified) continue;
      const file = files[i]?.file;
      if (!file) throw new Error('O arquivo selecionado mudou. Remova-o e tente novamente.');
      activeFileName = file.name;
      onStatus(`Confirmando arquivo ${i + 1} de ${slots.length}…`);
      try {
        await deps.supportRequest('verify', {submission_id: reservation.submission_id, slot_id: slot.slot_id}, capability);
        continue;
      } catch (e) { if (e.code !== 'file_missing') throw e; }
      await deps.uploadSupportFile(slot.upload_url, file);
      await deps.supportRequest('verify', {submission_id: reservation.submission_id, slot_id: slot.slot_id}, capability);
    }
    activeFileName = '';
    onStatus('Salvando relato…');
    return await deps.supportRequest('complete', {submission_id: reservation.submission_id}, capability);
  } catch (error) {
    error.activeFileName = activeFileName;
    throw error;
  }
}
