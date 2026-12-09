import { z } from 'zod'
import type { EventInput } from './types'

export const eventInputSchema = z.object({
  eventType: z.enum(['College Fest', 'Conference', 'Wedding', 'Birthday', 'Other']),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Event date must use YYYY-MM-DD format'),
  budget: z.number().int('Budget must be a whole number').positive('A valid positive event budget is required.'),
  guestCount: z.number().int('Guest count must be a whole number').positive('Guest count must be greater than zero.'),
}).strict()

export function validateEventInput(value: unknown): EventInput {
  const parsed = eventInputSchema.parse(value)
  const calendarDate = new Date(`${parsed.eventDate}T00:00:00.000Z`)
  if (
    Number.isNaN(calendarDate.getTime())
    || calendarDate.toISOString().slice(0, 10) !== parsed.eventDate
  ) {
    throw new z.ZodError([{
      code: 'custom',
      path: ['eventDate'],
      message: 'Event date must be a valid calendar date in YYYY-MM-DD format.',
    }])
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const date = new Date(`${parsed.eventDate}T00:00:00`)
  if (Number.isNaN(date.getTime()) || date < today) {
    throw new z.ZodError([{
      code: 'custom',
      path: ['eventDate'],
      message: 'Event date must be today or a future date.',
    }])
  }
  return parsed
}
