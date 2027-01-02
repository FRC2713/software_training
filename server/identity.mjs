import { readSuiteIdentity } from '@frc2713/hawk-kit/identity'

const LOCAL_USER = {
  userKey: 'local-dev',
  slackUserId: 'local-dev',
  slackTeamId: 'local',
  slackName: 'Local Developer',
}

/** The member Hawk Suite's gateway signed in, or null. Without the gateway
 * everyone is one local developer. */
export function createResolveUser({ trustProxy, teamId }) {
  return (req) => {
    if (!trustProxy) return LOCAL_USER
    const member = readSuiteIdentity(req.headersDistinct, teamId)
    return (
      member && {
        userKey: `${member.teamId}:${member.userId}`,
        slackUserId: member.userId,
        slackTeamId: member.teamId,
        slackName: member.name ?? member.userId,
      }
    ) ?? null
  }
}
