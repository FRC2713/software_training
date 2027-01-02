import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createResolveUser } from './identity.mjs'

const member = {
  'x-token-subject': ['slack:TTEAM:UMAYA'],
  'x-hawk-slack-team': ['TTEAM'],
  'x-hawk-slack-user': ['UMAYA'],
  'x-token-user-roles': ['authp/user suite/member'],
  'x-token-user-name': ['Maya'],
}
const resolve = createResolveUser({ trustProxy: true, teamId: 'TTEAM' })

test('reads the member the gateway signed in, under the key progress is saved with', () => {
  assert.deepEqual(resolve({ headersDistinct: member }), {
    userKey: 'TTEAM:UMAYA',
    slackUserId: 'UMAYA',
    slackTeamId: 'TTEAM',
    slackName: 'Maya',
  })
  const { 'x-token-user-name': _name, ...unnamed } = member
  assert.equal(resolve({ headersDistinct: unnamed }).slackName, 'UMAYA')
})

test('refuses an incomplete, foreign or repeated identity', () => {
  for (const change of [
    { 'x-token-subject': undefined },
    { 'x-token-subject': ['slack:TTEAM:UOTHER'] },
    { 'x-hawk-slack-team': ['TOTHER'] },
    { 'x-hawk-slack-user': ['UMAYA', 'UOTHER'] },
    { 'x-token-user-roles': ['authp/user'] },
  ])
    assert.equal(resolve({ headersDistinct: { ...member, ...change } }), null)
  const anyTeam = createResolveUser({ trustProxy: true, teamId: '' })
  assert.equal(anyTeam({ headersDistinct: member }), null)
})

test('is one local developer when nothing signs people in', () => {
  const local = createResolveUser({ trustProxy: false, teamId: '' })
  assert.equal(local({ headersDistinct: member }).userKey, 'local-dev')
})
