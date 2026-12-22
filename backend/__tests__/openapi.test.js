const request = require('supertest')

const { createApp } = require('../app')
const spec = require('../../public/openapi.json')

const app = createApp()

function exampleUrl(path, parameters = []) {
  const query = new URLSearchParams()
  let url = `${spec.servers[0].url}${path}`
  for (const { name, in: place, example } of parameters) {
    if (place === 'path') url = url.replace(`{${name}}`, example)
    else if (example !== undefined) query.set(name, example)
  }
  return `${url}?${query}`
}

describe('the documented API', () => {
  it.each(Object.entries(spec.paths))('answers GET %s with its example values', async (path, { get }) => {
    const response = await request(app).get(exampleUrl(path, get.parameters))

    expect(response.status).toBe(200)
    expect(response.type).toBe('application/json')
  })

  it('answers 404 for a game that does not exist', async () => {
    expect((await request(app).get('/api/games/not-a-real-game')).status).toBe(404)
  })
})
