import { Elysia } from 'elysia'
import { randomUUID } from 'crypto'

export const requestId = new Elysia({ name: 'request-id' })
    .derive({ as: 'global' }, ({ request }) => {
        const incoming = request.headers.get('x-request-id')
        return { requestId: incoming ?? randomUUID() }
    })
    .onAfterHandle({ as: 'global' }, ({ requestId, set }) => {
        set.headers['x-request-id'] = requestId
    })