import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, createTeam, editTeam, nominate, stats, resetTeam, setStatus, decode, activeTeam } from '../dist/model.js';

test('persistence and initial state', () => {
  const state = initialState();
  assert.deepEqual(decode(JSON.stringify(state)), state);
  assert.equal(state.teams.length, 1);
  assert.equal(activeTeam(state).members.length, 0);
});
test('team names are trimmed; blank and duplicate members are omitted', () => {
  const team = createTeam(' Dev ', '  Ana\n\nana\n Beto \r\nCaro');
  assert.equal(team.name, 'Dev');
  assert.deepEqual(team.members.map(m => m.name), ['Ana', 'Beto', 'Caro']);
});
test('editing preserves statuses and valid nomination', () => {
  const team = createTeam('Dev', 'Ana\nBeto\nCaro');
  setStatus(team, 'Ana', 'spoken');
  setStatus(team, 'Beto', 'absent');
  assert.equal(nominate(team), 'Caro');
  editTeam(team, 'Nuevo', 'ana\nBETO\nCARO\nDani');
  assert.deepEqual(team.members.map(m => m.status), ['spoken', 'absent', 'pending', 'pending']);
  assert.equal(team.next, 'CARO');
  editTeam(team, 'Nuevo', 'ana\nBETO\nDani');
  assert.equal(team.next, null);
});
test('random nomination excludes spoken and absent members and avoids immediate repeat', () => {
  const team = createTeam('Dev', 'Ana\nBeto\nCaro\nDani');
  setStatus(team, 'Ana', 'spoken'); setStatus(team, 'Beto', 'absent');
  assert.equal(nominate(team, () => 0), 'Caro');
  assert.equal(nominate(team, () => 0), 'Dani');
  setStatus(team, 'Dani', 'spoken');
  assert.equal(team.next, null);
  assert.equal(nominate(team), 'Caro');
  setStatus(team, 'Caro', 'absent');
  assert.equal(nominate(team), null);
});
test('progress excludes absences and handles zero present', () => {
  const team = createTeam('Dev', 'Ana\nBeto\nCaro');
  setStatus(team, 'Ana', 'spoken'); setStatus(team, 'Beto', 'absent');
  assert.deepEqual(stats(team), {spoken: 1, absent: 1, present: 2, pending: 1, percent: 50});
  setStatus(team, 'Ana', 'absent'); setStatus(team, 'Caro', 'absent');
  assert.equal(stats(team).percent, 0);
});
test('reset is scoped to one team and restores absences', () => {
  const one = createTeam('One', 'A\nB\nC');
  const two = createTeam('Two', 'D');
  setStatus(one, 'A', 'spoken'); setStatus(one, 'B', 'absent'); nominate(one);
  setStatus(two, 'D', 'spoken');
  resetTeam(one);
  assert.ok(one.members.every(m => m.status === 'pending'));
  assert.equal(one.next, null);
  assert.equal(two.members[0].status, 'spoken');
});
test('restoring a selected team preserves progress and settings', () => {
  const state = initialState();
  const team = createTeam('Other', 'A\nB');
  state.teams.push(team); state.activeTeam = team.id;
  state.theme = 'light'; state.alwaysOnTop = true;
  setStatus(team, 'A', 'spoken'); nominate(team);
  const restored = decode(JSON.stringify(state));
  assert.deepEqual(restored, state);
  assert.equal(activeTeam(restored).next, 'B');
});
test('malformed stored data is rejected rather than silently overwritten', () => {
  assert.throws(() => decode('{'));
  assert.throws(() => decode('{"version":2,"teams":[]}'));
  assert.throws(() => decode('{"version":1,"teams":[{"id":"x","name":"T","members":[{"name":"A","status":"bad"}]}]}'));
});
