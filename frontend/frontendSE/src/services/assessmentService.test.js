import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAssessment } from './assessmentService.js'

test('createAssessment sends the assessment body with the session token', async () => {
  const originalFetch = globalThis.fetch
  let requestUrl
  let requestOptions

  globalThis.fetch = async (url, options) => {
    requestUrl = url
    requestOptions = options
    return {
      ok: true,
      json: async () => ({
        data: { id: '42', title: 'Lesson quiz' },
      }),
    }
  }

  const assessment = {
    title: 'Lesson quiz',
    course_id: '10',
    lesson_id: '20',
    questions: [],
  }

  try {
    const result = await createAssessment('session-token', assessment)

    assert.equal(requestUrl, 'http://localhost:3000/assessments/')
    assert.equal(requestOptions.method, 'POST')
    assert.equal(requestOptions.credentials, 'include')
    assert.equal(requestOptions.headers.Authorization, 'Bearer session-token')
    assert.deepEqual(JSON.parse(requestOptions.body), assessment)
    assert.deepEqual(result, { id: '42', title: 'Lesson quiz' })
  } finally {
    globalThis.fetch = originalFetch
  }
})
