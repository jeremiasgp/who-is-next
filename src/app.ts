import { activeTeam, createTeam, decode, editTeam, initialState, nominate, resetTeam, setStatus, stats, STORAGE_KEY, type Member, type State, type Team } from './model.js';

interface DesktopWindow { setAlwaysOnTop(value: boolean): Promise<void>; isAlwaysOnTop(): Promise<boolean> }
type DesktopGlobal = { __TAURI__?: { window: { getCurrentWindow(): DesktopWindow } } };
const desktop = (window as Window & DesktopGlobal).__TAURI__?.window.getCurrentWindow();
function el<T extends HTMLElement>(id: string): T { return document.getElementById(id) as T; }
const teamSelect = el<HTMLSelectElement>('team-select');
const people = el('people');
const pinButton = el<HTMLButtonElement>('pin');
const themeButton = el<HTMLButtonElement>('theme');
const nominateButton = el<HTMLButtonElement>('nominate');
const resetButton = el<HTMLButtonElement>('reset');
const notice = el('notice');
const editor = el<HTMLDialogElement>('editor');
const editorForm = el<HTMLFormElement>('editor-form');
const teamName = el<HTMLInputElement>('team-name');
const memberNames = el<HTMLTextAreaElement>('member-names');
const editorError = el('editor-error');
const deleteButton = el<HTMLButtonElement>('delete-team');
const confirmDialog = el<HTMLDialogElement>('confirm');
let editingId: string | null = null;
let state: State;
let persistenceEnabled = true;
let pinBusy = false;

function warn(message: string): void { notice.textContent = message; notice.hidden = false; }
try {
  state = decode(localStorage.getItem(STORAGE_KEY));
} catch {
  state = initialState();
  persistenceEnabled = false;
  warn('No se pudieron leer los datos locales. Esta sesión no sobrescribirá los datos guardados.');
}
function save(): void {
  if (!persistenceEnabled) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { warn('No se pudieron guardar los cambios. Permanecerán solo en esta sesión.'); }
}
function announce(message: string): void { el('announcement').textContent = message; }

function commit(message?: string): void { save(); render(); if (message) announce(message); }

function makeButton(className: string, label: string, text: string, action: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.textContent = text;
  button.addEventListener('click', action);
  return button;
}

function updateMember(team: Team, member: Member, action: 'main' | 'absent'): void {
  const next = action === 'absent' ? (member.status === 'absent' ? 'pending' : 'absent') : (member.status === 'pending' ? 'spoken' : 'pending');
  const scroll = people.scrollTop;
  setStatus(team, member.name, next);
  commit(member.name + ': ' + ({spoken: 'ya habló', pending: 'pendiente', absent: 'ausente'}[next]));
  // Return keyboard focus to the same member in its new group.
  const rows = people.querySelectorAll<HTMLDivElement>('.member');
  for (const row of rows) {
    if (row.dataset.name === member.name) {
      row.querySelector<HTMLButtonElement>(action === 'main' ? '.member-main' : '.absent-toggle')?.focus({preventScroll: true});
      break;
    }
  }
  people.scrollTop = scroll;
}

function memberRow(team: Team, member: Member): HTMLDivElement {
  const row = document.createElement('div');
  row.dataset.name = member.name;
  row.className = 'member ' + member.status + (team.next === member.name ? ' nominated' : '');
  const label = member.status === 'pending' ? 'Marcar como que ya habló: ' : 'Volver a pendientes: ';
  const main = makeButton('member-main', label + member.name, '', () => updateMember(team, member, 'main'));
  const indicator = document.createElement('span');
  indicator.className = 'status-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.textContent = member.status === 'spoken' ? '✓' : member.status === 'absent' ? '–' : '';
  const name = document.createElement('span');
  name.className = 'member-name';
  name.textContent = member.name;
  main.append(indicator, name);
  if (team.next === member.name) {
    const tag = document.createElement('span');
    tag.className = 'next-label'; tag.textContent = 'Siguiente';
    main.append(tag);
  }
  const absent = makeButton('absent-toggle', (member.status === 'absent' ? 'Marcar presente: ' : 'Marcar ausente: ') + member.name, member.status === 'absent' ? '↩' : '⊘', () => updateMember(team, member, 'absent'));
  row.append(main, absent);
  return row;
}

function addGroup(team: Team, title: string, status: Member['status']): void {
  const members = team.members.filter(m => m.status === status);
  if (!members.length) return;
  const section = document.createElement('section'); section.className = 'group';
  const heading = document.createElement('h2'); heading.textContent = title;
  const count = document.createElement('span'); count.textContent = String(members.length); heading.append(count);
  const list = document.createElement('div'); list.className = 'member-list';
  for (const member of members) list.append(memberRow(team, member));
  section.append(heading, list); people.append(section);
}

function render(): void {
  const team = activeTeam(state);
  document.documentElement.dataset.theme = state.theme;
  const themeLabel = state.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  themeButton.setAttribute('aria-label', themeLabel);
  themeButton.title = themeLabel;
  themeButton.querySelector('span')!.textContent = state.theme === 'dark' ? '☼' : '☾';
  pinButton.setAttribute('aria-pressed', String(state.alwaysOnTop && !!desktop));
  pinButton.disabled = !desktop || pinBusy;
  pinButton.title = desktop ? (state.alwaysOnTop ? 'Desactivar siempre visible' : 'Mantener siempre visible') : 'Disponible en la aplicación de escritorio';
  teamSelect.replaceChildren(...state.teams.map(t => {
    const option = document.createElement('option'); option.value = t.id; option.textContent = t.name; return option;
  }));
  teamSelect.value = team.id;
  const {spoken, present, absent, pending, percent} = stats(team);
  el('progress-copy').textContent = `${spoken} de ${present} hablaron`;
  el('percent').textContent = percent + '%';
  el<HTMLProgressElement>('progress').value = percent;
  el('pending-count').textContent = pending + (pending === 1 ? ' pendiente' : ' pendientes');
  el('absent-count').textContent = absent + (absent === 1 ? ' ausente' : ' ausentes');
  nominateButton.disabled = pending === 0;
  resetButton.disabled = !team.members.some(m => m.status !== 'pending') && !team.next;
  const scroll = people.scrollTop;
  people.replaceChildren();
  if (!team.members.length) {
    const empty = document.createElement('div'); empty.className = 'empty';
    const message = document.createElement('p'); message.textContent = 'Todavía no hay integrantes.';
    empty.append(message, makeButton('primary', 'Agregar integrantes', 'Agregar integrantes', () => openEditor(team)));
    people.append(empty);
  } else {
    addGroup(team, 'Pendientes', 'pending');
    if (!pending && present > 0) { const message = document.createElement('p'); message.className = 'empty done'; message.textContent = '✓ Todos los presentes hablaron'; people.append(message); }
    addGroup(team, 'Ya hablaron', 'spoken');
    addGroup(team, 'Ausentes', 'absent');
  }
  people.scrollTop = scroll;
}

function openEditor(team?: Team): void {
  editingId = team?.id ?? null;
  el('editor-heading').textContent = team ? 'Editar equipo' : 'Nuevo equipo';
  teamName.value = team?.name ?? '';
  memberNames.value = team?.members.map(m => m.name).join('\n') ?? '';
  editorError.hidden = true;
  deleteButton.hidden = !team || state.teams.length === 1;
  editor.showModal();
  (team ? memberNames : teamName).focus();
}

function confirmAction(title: string, message: string, accept: string): Promise<boolean> {
  el('confirm-title').textContent = title;
  el('confirm-copy').textContent = message;
  el('confirm-accept').textContent = accept;
  confirmDialog.returnValue = 'cancel';
  return new Promise(resolve => {
    confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'accept'), {once: true});
    confirmDialog.showModal();
  });
}

teamSelect.addEventListener('change', () => { state.activeTeam = teamSelect.value; people.scrollTop = 0; commit(); });
el('edit-team').addEventListener('click', () => openEditor(activeTeam(state)));
el('add-team').addEventListener('click', () => openEditor());
el('close-editor').addEventListener('click', () => editor.close());
editorForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = teamName.value.trim();
  if (!name) { editorError.textContent = 'Ingresá un nombre para el equipo.'; editorError.hidden = false; return; }
  const duplicate = state.teams.some(t => t.id !== editingId && t.name.toLowerCase() === name.toLowerCase());
  if (duplicate) { editorError.textContent = 'Ya existe un equipo con ese nombre.'; editorError.hidden = false; return; }
  const team = state.teams.find(t => t.id === editingId);
  if (team) editTeam(team, name, memberNames.value);
  else { const created = createTeam(name, memberNames.value); state.teams.push(created); state.activeTeam = created.id; }
  editor.close(); commit('Equipo guardado');
});
deleteButton.addEventListener('click', async () => {
  const team = state.teams.find(t => t.id === editingId);
  if (!team || state.teams.length <= 1) return;
  if (await confirmAction('Eliminar equipo', `Se eliminarán los integrantes y el progreso de "${team.name}".`, 'Eliminar')) {
    state.teams = state.teams.filter(t => t.id !== team.id);
    if (state.activeTeam === team.id) state.activeTeam = state.teams[0]!.id;
    editor.close(); commit('Equipo eliminado');
  }
});
nominateButton.addEventListener('click', () => {
  const team = activeTeam(state);
  const name = nominate(team); commit(name ? 'Siguiente: ' + name : 'No quedan pendientes');
  people.querySelector('.nominated')?.scrollIntoView({block: 'nearest'});
});
resetButton.addEventListener('click', async () => {
  const team = activeTeam(state);
  if (await confirmAction('¿Reiniciar daily?', 'Todos los integrantes del equipo volverán a pendientes, incluidos los ausentes.', 'Reiniciar')) {
    resetTeam(team); commit('Daily reiniciada');
  }
});
themeButton.addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; commit(); });

async function setPinned(value: boolean): Promise<void> {
  if (!desktop || pinBusy) return;
  pinBusy = true;
  pinButton.disabled = true;
  try {
    await desktop.setAlwaysOnTop(value);
    state.alwaysOnTop = await desktop.isAlwaysOnTop();
    commit(state.alwaysOnTop ? 'Ventana siempre visible' : 'Ventana normal');
  } catch {
    warn('No se pudo cambiar el estado de siempre visible.');
    try { state.alwaysOnTop = await desktop.isAlwaysOnTop(); commit(); } catch { /* Keep last known state. */ }
  } finally { pinBusy = false; pinButton.disabled = false; }
}
pinButton.addEventListener('click', () => { void setPinned(!state.alwaysOnTop); });

render(); save();
if (desktop) void setPinned(state.alwaysOnTop);
