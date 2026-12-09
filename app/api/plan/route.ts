import { NextRequest, NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { createEventPlan } from '../../../lib/server/event-planner'
import { checkPlanRateLimit } from '../../../lib/server/rate-limit'
import { validateEventInput } from '../../../lib/server/validation'

export const runtime = 'nodejs'
const MAX_REQUEST_BYTES = 16 * 1024

class PayloadTooLargeError extends Error {}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    throw new PayloadTooLargeError()
  }

  const reader = request.body?.getReader()
  if (!reader) throw new Error('Empty request body')
  const chunks: Uint8Array[] = []
  let size = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_REQUEST_BYTES) {
      await reader.cancel()
      throw new PayloadTooLargeError()
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown
}

export async function POST(request: NextRequest) {
  const limit = checkPlanRateLimit(request)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many planning requests. Please wait a minute and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(limit.retryAfterSeconds),
          'X-RateLimit-Limit': '10',
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Content-Type must be application/json.' }, { status: 415 })
  }

  let body: unknown
  try {
    body = await readJsonBody(request)
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ error: 'Request body exceeds the 16 KB limit.' }, { status: 413 })
    }
    return NextResponse.json({ error: 'Malformed JSON in the request body.' }, { status: 400 })
  }

  try {
    const input = validateEventInput(body)
    const plan = await createEventPlan(input)
    return NextResponse.json(plan)
  } catch (error) {
    if (error instanceof ZodError) {
      const firstIssue = error.issues[0]
      return NextResponse.json(
        { error: firstIssue?.message ?? 'The request contains invalid event planning details.' },
        { status: 400 },
      )
    }
    console.error('Event planning request failed')
    return NextResponse.json(
      { error: 'The planning service could not generate a plan. Please try again.' },
      { status: 500 },
    )
  }
}
