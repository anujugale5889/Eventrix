import { GoogleGenAI } from '@google/genai'
import { toJSONSchema, type ZodType } from 'zod'

const MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_MS = 15_000
const MAX_UNAVAILABLE_RETRIES = 1

export type AgentName = 'Mastermind' | 'Workhorse' | "Devil's Advocate"

export type AgentDiagnostic = {
  agent: AgentName
  category:
    | 'missing_api_key'
    | 'provider_error'
    | 'timeout'
    | 'empty_response'
    | 'invalid_json'
    | 'schema_validation_failed'
    | 'semantic_validation_failed'
    | 'live_output_validated'
  providerStatus: number | null
  responseReceived: boolean
  jsonParsingFailed: boolean
  schemaValidationFailed: boolean
  timeoutOccurred: boolean
  schemaIssuePaths?: string[]
}

export function logAgentDiagnostic(diagnostic: AgentDiagnostic): void {
  console.warn(`[eventrix-agent] ${JSON.stringify(diagnostic)}`)
}

function providerStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) return null
  return typeof error.status === 'number' ? error.status : null
}

export function parseStructuredAgentJson<T>(text: string, schema: ZodType<T>): T | null {
  try {
    const parsed: unknown = JSON.parse(text)
    const validated = schema.safeParse(parsed)
    return validated.success ? validated.data : null
  } catch {
    return null
  }
}

export async function generateStructuredAgentOutput<T>(
  agent: AgentName,
  roleInstructions: string,
  input: unknown,
  schema: ZodType<T>,
  enabled = true,
): Promise<T | null> {
  if (!enabled) return null
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    logAgentDiagnostic({
      agent,
      category: 'missing_api_key',
      providerStatus: null,
      responseReceived: false,
      jsonParsingFailed: false,
      schemaValidationFailed: false,
      timeoutOccurred: false,
    })
    return null
  }

  const ai = new GoogleGenAI({ apiKey })
  const systemInstruction = `${roleInstructions}\nThe output must conform exactly to this JSON Schema:\n${JSON.stringify(toJSONSchema(schema))}`

  for (let attempt = 0; attempt <= MAX_UNAVAILABLE_RETRIES; attempt++) {
    let timeout: ReturnType<typeof setTimeout> | undefined
    let timeoutOccurred = false
    let responseReceived = false
    try {
      const request = ai.models.generateContent({
        model: MODEL,
        contents: JSON.stringify(input),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
        },
      })
      const response = await Promise.race([
        request,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            timeoutOccurred = true
            reject(new Error('Gemini request timed out'))
          }, TIMEOUT_MS)
        }),
      ])
      responseReceived = true
      const text = response.text?.trim()
      if (!text) {
        logAgentDiagnostic({
          agent,
          category: 'empty_response',
          providerStatus: null,
          responseReceived,
          jsonParsingFailed: false,
          schemaValidationFailed: false,
          timeoutOccurred,
        })
        return null
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(text) as unknown
      } catch {
        logAgentDiagnostic({
          agent,
          category: 'invalid_json',
          providerStatus: null,
          responseReceived,
          jsonParsingFailed: true,
          schemaValidationFailed: false,
          timeoutOccurred,
        })
        return null
      }

      const validated = schema.safeParse(parsed)
      if (!validated.success) {
        logAgentDiagnostic({
          agent,
          category: 'schema_validation_failed',
          providerStatus: null,
          responseReceived,
          jsonParsingFailed: false,
          schemaValidationFailed: true,
          timeoutOccurred,
          schemaIssuePaths: validated.error.issues
            .map(issue => issue.path.join('.'))
            .filter(Boolean)
            .slice(0, 20),
        })
        return null
      }

      logAgentDiagnostic({
        agent,
        category: 'live_output_validated',
        providerStatus: null,
        responseReceived,
        jsonParsingFailed: false,
        schemaValidationFailed: false,
        timeoutOccurred,
      })
      return validated.data
    } catch (error) {
      const status = providerStatus(error)
      logAgentDiagnostic({
        agent,
        category: timeoutOccurred ? 'timeout' : 'provider_error',
        providerStatus: status,
        responseReceived,
        jsonParsingFailed: false,
        schemaValidationFailed: false,
        timeoutOccurred,
      })
      if (status !== 503 || attempt >= MAX_UNAVAILABLE_RETRIES) return null
      await new Promise(resolve => setTimeout(resolve, 500))
    } finally {
      if (timeout) clearTimeout(timeout)
    }
  }
  return null
}
