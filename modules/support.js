import {SUPPORT_MAX_DESCRIPTION, SUPPORT_MAX_FILES, SUPPORT_MAX_FILE_BYTES, capturePageUrl, normalizeCreatePayload, ticketReferenceFromId, validateFileDescriptor} from './support-validation.mjs';
import {supportRequest, uploadSupportFile} from '../services/support.js';
import {readSession} from '../services/auth-session.js';

const form = document.getElementById('support-form');
const description = document.getElementById('support-description');
const email = document.getElementById('support-email');
const fileInput = document.getElementById('support-files');
const fileList = document.getElementById('support-file-list');
const fileCount = document.getElementById('support-file-count');
const descriptionCount = document.getElementById('support-description-count');
const errorBox = document.getElementById('support-error');
const status = document.getElementById('support-status');
const submit = document.getElementById('support-submit');
const success = document.getElementById('support-success');
const reference = document.getElementById('support-reference');
const selectedFiles = [];
let capability = '';
let pendingPayload = '';
let emailEdited = false;
let busy = false;

function updateDescriptionCount() {
  const length = Array.from(description.value.trim()).length;
  descriptionCount.textContent = `${length.toLocaleString('pt-BR')} / ${SUPPORT_MAX_DESCRIPTION.toLocaleString('pt-BR')}`;
}

function setStatus(message = '', tone = '') {
  status.textContent = message;
  if (tone) status.dataset.tone = tone; else delete status.dataset.tone;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.replaceChildren();
  [description, email, fileInput].forEach(field => field.removeAttribute('aria-invalid'));
}

function showError(message, fieldName = '', details = {}) {
  const code = typeof details === 'string' ? details : details.code || '';
  errorBox.replaceChildren(document.createTextNode(message));
  if (details.slotId) {
    const file = selectedFiles.find(item => item.slotId === details.slotId);
    if (file) errorBox.append(document.createTextNode(` Arquivo: ${file.file.name}.`));
  }
  const target = fieldName === 'description' ? description : fieldName === 'contact_email' ? email : fieldName === 'files' ? fileInput : null;
  if (target) {
    target.setAttribute('aria-invalid', 'true');
    const link = document.createElement('a');
    link.href = `#${target.id}`;
    link.className = 'support-error-link';
    link.textContent = fieldName === 'files' ? 'Revise os arquivos.' : 'Corrija o campo indicado.';
    link.addEventListener('click', event => { event.preventDefault(); target.focus(); });
    errorBox.append(document.createTextNode(' '), link);
  }
  if (code === 'expired' || code === 'principal_changed') {
    const restart = document.createElement('button');
    restart.type = 'button';
    restart.className = 'support-error-restart';
    restart.textContent = 'Reiniciar envio mantendo os dados';
    restart.addEventListener('click', () => {
      resetPending();
      clearError();
      setStatus('Envio reiniciado. Seus dados continuam no formulário.');
      submit.focus();
    });
    errorBox.append(document.createElement('br'), restart);
  }
  if (Number(details.retryAfter) > 0) errorBox.append(document.createTextNode(` Aguarde ${Math.ceil(details.retryAfter)} segundos antes de tentar novamente.`));
  errorBox.hidden = false;
  errorBox.focus();
  setStatus('', 'error');
}

function revoke(item) {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
}

function resetPending() {
  capability = '';
  pendingPayload = '';
}

function renderFiles() {
  fileList.replaceChildren();
  fileCount.textContent = `${selectedFiles.length} de ${SUPPORT_MAX_FILES}`;
  selectedFiles.forEach((item, index) => {
    const row = document.createElement('li');
    row.className = 'support-file-item';
    const info = document.createElement('div');
    info.className = 'support-file-info';
    const preview = document.createElement('span');
    preview.className = 'support-file-preview';
    if (item.previewUrl && item.file.type.startsWith('image/')) {
      const image = document.createElement('img');
      image.src = item.previewUrl;
      image.alt = '';
      preview.append(image);
    } else if (item.previewUrl && item.file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = item.previewUrl;
      video.controls = true;
      video.preload = 'metadata';
      video.setAttribute('aria-label', `Prévia de ${item.file.name}`);
      preview.append(video);
    } else {
      preview.textContent = item.file.type === 'application/pdf' ? 'PDF' : item.file.type === 'text/plain' ? 'TXT' : 'Arquivo';
    }
    const detail = document.createElement('div');
    detail.className = 'support-file-detail';
    const name = document.createElement('div');
    name.className = 'support-file-name';
    name.textContent = item.file.name;
    const size = document.createElement('div');
    size.className = 'support-file-size';
    size.textContent = `${(item.file.size / 1_000_000).toLocaleString('pt-BR', {maximumFractionDigits: 2})} MB`;
    detail.append(name, size);
    info.append(preview, detail);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'support-file-remove';
    remove.textContent = 'Remover';
    remove.setAttribute('aria-label', `Remover ${item.file.name}`);
    remove.addEventListener('click', () => {
      revoke(item);
      selectedFiles.splice(index, 1);
      resetPending();
      renderFiles();
      clearError();
    });
    row.append(info, remove);
    fileList.append(row);
  });
}

function safePreview(file) {
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) return URL.createObjectURL(file);
  return '';
}

fileInput.addEventListener('change', () => {
  const problems = [];
  for (const file of fileInput.files || []) {
    const check = validateFileDescriptor({name: file.name, mime: file.type, size: file.size});
    if (!check.ok) {
      problems.push(`${file.name || 'Arquivo'}: ${check.message}`);
      continue;
    }
    if (selectedFiles.length >= SUPPORT_MAX_FILES) {
      problems.push(`${file.name}: o limite é de ${SUPPORT_MAX_FILES} arquivos.`);
      continue;
    }
    selectedFiles.push({id: crypto.randomUUID(), file, previewUrl: safePreview(file)});
  }
  fileInput.value = '';
  if (problems.length) showError(problems.join(' '), 'files');
  else clearError();
  resetPending();
  renderFiles();
});

description.addEventListener('input', () => { updateDescriptionCount(); description.removeAttribute('aria-invalid'); resetPending(); });
email.addEventListener('input', () => { emailEdited = true; email.removeAttribute('aria-invalid'); resetPending(); });

function prefillEmail() {
  if (!emailEdited) email.value = readSession()?.user?.email || '';
}

window.addEventListener('cj7:account-updated', prefillEmail);
prefillEmail();
updateDescriptionCount();

function makeCapability() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function setBusy(value) {
  busy = value;
  form.setAttribute('aria-busy', String(value));
  submit.disabled = value;
  submit.textContent = value ? 'Enviando…' : 'Enviar relato';
  description.disabled = value;
  email.disabled = value;
  fileInput.disabled = value;
  fileList.querySelectorAll('button').forEach(button => { button.disabled = value; });
}

function publicPayload() {
  return {
    description: description.value,
    contact_email: email.value,
    page_url: capturePageUrl(),
    user_agent: navigator.userAgent,
    files: selectedFiles.map(({file}) => ({name: file.name, mime: file.type, size: file.size})),
  };
}

function showSuccess(result) {
  const shortReference = result.reference || ticketReferenceFromId(result.ticket_id);
  if (!shortReference) throw new Error('invalid_receipt');
  reference.textContent = shortReference;
  form.hidden = true;
  success.hidden = false;
  success.focus();
  selectedFiles.splice(0).forEach(revoke);
  resetPending();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  clearError();
  const normalized = normalizeCreatePayload(publicPayload());
  if (!normalized.ok) {
    showError(normalized.message, normalized.field);
    return;
  }
  const serialized = JSON.stringify(normalized.payload);
  if (!capability || serialized !== pendingPayload) {
    capability = makeCapability();
    pendingPayload = serialized;
  }
  setBusy(true);
  let activeFileName = '';
  try {
    setStatus('Preparando o envio…');
    const reservation = await supportRequest('create', normalized.payload, capability);
    if (reservation.ticket_id) { showSuccess(reservation); return; }
    const slots = reservation.slots || [];
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index];
      if (selectedFiles[index]) selectedFiles[index].slotId = slot.slot_id;
      if (slot.verified) continue;
      const file = selectedFiles[index]?.file;
      if (!file) throw new Error('O arquivo selecionado mudou. Remova-o e tente novamente.');
      activeFileName = file.name;
      setStatus(`Confirmando arquivo ${index + 1} de ${slots.length}…`);
      try {
        await supportRequest('verify', {submission_id: reservation.submission_id, slot_id: slot.slot_id}, capability);
        continue;
      } catch (verifyError) {
        if (verifyError.code !== 'file_missing') throw verifyError;
      }
      await uploadSupportFile(slot.upload_url, file);
      await supportRequest('verify', {submission_id: reservation.submission_id, slot_id: slot.slot_id}, capability);
    }
    activeFileName = '';
    setStatus('Salvando relato…');
    const result = await supportRequest('complete', {submission_id: reservation.submission_id}, capability);
    showSuccess(result);
  } catch (error) {
    showError(`${error?.message || 'Não foi possível enviar. Seus dados continuam no formulário; tente novamente.'}${activeFileName ? ` (${activeFileName})` : ''}`, error?.field || '', error || {});
  } finally {
    setBusy(false);
  }
});

document.getElementById('support-another').addEventListener('click', () => {
  form.reset();
  selectedFiles.splice(0).forEach(revoke);
  resetPending();
  emailEdited = false;
  renderFiles();
  updateDescriptionCount();
  prefillEmail();
  clearError();
  setStatus('');
  success.hidden = true;
  form.hidden = false;
  description.focus();
});

window.addEventListener('pagehide', () => selectedFiles.forEach(revoke), {once: true});
