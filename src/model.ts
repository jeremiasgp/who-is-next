export type Status = 'pending' | 'spoken' | 'absent';
export interface Member { name: string; status: Status }
export interface Team { id: string; name: string; members: Member[]; next: string | null }
export interface State {
  version: 1;
  teams: Team[];
  activeTeam: string;
  theme: 'dark' | 'light';
  alwaysOnTop: boolean;
}
export const STORAGE_KEY = 'whos-next-v1';
export const key = (name: string): string => name.trim().toLowerCase();

export function createTeam(name: string, names = ''): Team {
  return { id: crypto.randomUUID(), name: name.trim(), members: parseMembers(names), next: null };
}

export function initialState(): State {
  const team = createTeam('Mi equipo');
  return { version: 1, teams: [team], activeTeam: team.id, theme: 'dark', alwaysOnTop: false };
}

export function parseMembers(text: string, previous: Member[] = []): Member[] {
  const seen = new Set<string>();
  const known = new Map(previous.map(m => [key(m.name), m.status]));
  const result: Member[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line.trim();
    const id = key(name);
    if (!name || seen.has(id)) continue;
    seen.add(id);
    result.push({ name, status: known.get(id) ?? 'pending' });
  }
  return result;
}

export function editTeam(team: Team, name: string, names: string): void {
  team.name = name.trim();
  team.members = parseMembers(names, team.members);
  team.next = team.members.find(m => key(m.name) === key(team.next ?? '') && m.status === 'pending')?.name ?? null;
}

export function activeTeam(state: State): Team {
  return state.teams.find(t => t.id === state.activeTeam) ?? state.teams[0]!;
}

export function setStatus(team: Team, name: string, status: Status): void {
  const member = team.members.find(m => m.name === name);
  if (!member) return;
  member.status = status;
  if (team.next === name && status !== 'pending') team.next = null;
}

export function nominate(team: Team, random: () => number = Math.random): string | null {
  const pending = team.members.filter(m => m.status === 'pending');
  const other = pending.filter(m => m.name !== team.next);
  const pool = other.length ? other : pending;
  team.next = pool[Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)))]?.name ?? null;
  return team.next;
}

export function resetTeam(team: Team): void {
  team.next = null;
  for (const member of team.members) member.status = 'pending';
}

export function stats(team: Team) {
  const spoken = team.members.filter(m => m.status === 'spoken').length;
  const absent = team.members.filter(m => m.status === 'absent').length;
  const present = team.members.length - absent;
  return { spoken, absent, present, pending: present - spoken, percent: present ? Math.round(spoken / present * 100) : 0 };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function decode(raw: string | null): State {
  if (!raw) return initialState();
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.teams)) {
    throw new Error('Formato de datos desconocido.');
  }
  const ids = new Set<string>();
  const teams: Team[] = [];
  for (const item of value.teams) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id ||
        typeof item.name !== 'string' || !item.name.trim() || !Array.isArray(item.members) ||
        ids.has(item.id)) throw new Error('Equipo inválido.');
    ids.add(item.id);
    const names = new Set<string>();
    const members: Member[] = [];
    for (const member of item.members) {
      if (!isRecord(member) || typeof member.name !== 'string' || !member.name.trim() ||
          !['pending', 'spoken', 'absent'].includes(String(member.status)) ||
          names.has(key(member.name))) throw new Error('Integrante inválido.');
      names.add(key(member.name));
      members.push({ name: member.name.trim(), status: member.status as Status });
    }
    const next = members.find(m => m.name === item.next && m.status === 'pending')?.name ?? null;
    teams.push({ id: item.id, name: item.name.trim(), members, next });
  }
  if (!teams.length) throw new Error('No hay equipos.');
  return {
    version: 1, teams,
    activeTeam: teams.find(t => t.id === value.activeTeam)?.id ?? teams[0]!.id,
    theme: value.theme === 'light' ? 'light' : 'dark',
    alwaysOnTop: value.alwaysOnTop === true
  };
}
