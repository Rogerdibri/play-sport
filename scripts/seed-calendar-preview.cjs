const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { AccountsService } = require('../apps/api/src/modules/accounts/accounts.service');
const { RegistrationService } = require('../apps/api/src/modules/live-scoring/registration.service');
const { OfficialScoringService } = require('../apps/api/src/modules/live-scoring/official-scoring.service');
const { registrationAge, venezuelaToday } = require('@playsport/shared');

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('La vista previa no se puede preparar en producción.');
  const directory = mkdtempSync(join(tmpdir(), 'playsport-calendar-preview-'));
  process.chdir(directory);
  const accounts = new AccountsService({ path: join(directory, '.local/accounts/accounts.sqlite') });
  const owner = await accounts.register({ email: 'cartelera-preview@example.test', displayName: 'Persona de prueba', password: 'Prueba123!' }, 'preview');
  const reviewer = await accounts.register({ email: 'revisor-preview@example.test', displayName: 'Revisor de prueba', password: 'Prueba123!' }, 'reviewer');
  process.env.PLAYSPORT_IDENTITY_REVIEWER_ACCOUNT_ID = reviewer.account.id;
  const photo = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 1, 2, 3, 4, 5, 6, 7, 8, 9, 255, 217]).toString('base64');
  accounts.submitIdentity(owner.token, { expectedAccountId: owner.account.id, requestId: randomUUID(), expectedRevision: 0,
    identification: 'V-99500001', fullName: 'Persona de prueba', birthDate: '1990-01-02', documentPhoto: photo, personalPhoto: photo, consent: true });
  accounts.reviewIdentity(reviewer.token, { expectedAccountId: reviewer.account.id, accountId: owner.account.id, expectedRevision: 1,
    decision: 'verified', reason: 'Entorno aislado', documentsMatch: true });
  const registry = new RegistrationService(undefined, input => {
    const person = accounts.verifiedPerson(input);
    return person ? { id: `PERSON${person.identity.actorId.slice('person:'.length).replace(/-/g, '').toUpperCase()}`,
      identification: person.identity.identification, fullName: person.identity.fullName,
      isMinor: registrationAge(person.identity.birthDate) < 18, registrationStatus: 'registered', privateIdentity: true } : null;
  });
  accounts.setRegisteredPersonLookup(input => registry.registeredPersonId(input));
  const scoring = new OfficialScoringService(registry, { path: join(directory, '.local/official-scoring/state.sqlite') });
  const date = venezuelaToday();
  for (const tournamentId of ['preview-torneo', 'preview-zona']) {
    scoring.configureTournamentAuthorization({ tournamentId, organizerId: 'org-preview', organizerIdentificationNumber: 'ORG1000', scorekeeperIds: [] });
    for (const teamId of tournamentId === 'preview-torneo' ? ['equipo-a', 'equipo-b', 'equipo-c', 'equipo-d'] : ['equipo-e', 'equipo-f']) {
      const identificationNumber = teamId === 'equipo-a' ? 'V-99500001' : `PLAYER${teamId.slice(-1).toUpperCase()}1000`;
      scoring.registerGlobalPlayer({ actorId: 'org-preview', player: { identificationNumber, displayName: `Integrante ${teamId}` } });
      scoring.configureTournamentTeamRoster({ tournamentId, organizerId: 'org-preview', teamId,
        managerId: `manager-${teamId}`, managerIdentificationNumber: `MANAGER${teamId.slice(-1).toUpperCase()}1000`, playerIdentificationNumbers: [identificationNumber] });
    }
  }
  for (const entry of [
    { gameId: 'preview-propio', tournamentId: 'preview-torneo', homeTeamId: 'equipo-a', awayTeamId: 'equipo-b', time: '10:00', stateId: 'VE-D', municipalityId: 'VE-D:girardot' },
    { gameId: 'preview-torneo-otro', tournamentId: 'preview-torneo', homeTeamId: 'equipo-c', awayTeamId: 'equipo-d', time: '12:00', stateId: 'VE-A', municipalityId: 'VE-A:libertador' },
    { gameId: 'preview-zona-otro', tournamentId: 'preview-zona', homeTeamId: 'equipo-e', awayTeamId: 'equipo-f', time: '15:00', stateId: 'VE-A', municipalityId: 'VE-A:libertador' },
  ]) {
    scoring.configureGameTeams({ tournamentId: entry.tournamentId, organizerId: 'org-preview', gameId: entry.gameId, homeTeamId: entry.homeTeamId, awayTeamId: entry.awayTeamId });
    scoring.configureGameDetails({ tournamentId: entry.tournamentId, organizerId: 'org-preview', gameId: entry.gameId, details: {
      tournamentName: entry.tournamentId === 'preview-torneo' ? 'Copa de prueba' : 'Liga de prueba',
      homeTeamName: entry.homeTeamId, awayTeamName: entry.awayTeamId, date, time: entry.time, venue: 'Estadio de prueba',
      stateId: entry.stateId, municipalityId: entry.municipalityId } });
  }
  scoring.onModuleDestroy(); accounts.onModuleDestroy();
  console.log(`Directorio aislado: ${directory}\nCuenta: cartelera-preview@example.test\nContraseña: Prueba123!\nFecha: ${date}`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });