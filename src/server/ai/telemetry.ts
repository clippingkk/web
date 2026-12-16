import {
  context,
  metrics,
  SpanStatusCode,
  trace,
  type Context,
  type Span,
} from '@opentelemetry/api'
import { logs, SeverityNumber } from '@opentelemetry/api-logs'
import type { LanguageModelUsage } from 'ai'

const tracer = trace.getTracer('clippingkk.web.ai')
const meter = metrics.getMeter('clippingkk.web.ai')
const logger = logs.getLogger('clippingkk.web.ai')

const generations = meter.createCounter('app.ai.generations')
const generationDuration = meter.createHistogram('app.ai.duration', {
  unit: 'ms',
})
const inputTokens = meter.createCounter('llm.tokens.input', { unit: 'tokens' })
const outputTokens = meter.createCounter('llm.tokens.output', {
  unit: 'tokens',
})
const results = meter.createCounter('app.ai.results')
const resultDuration = meter.createHistogram('app.ai.result.duration', {
  unit: 'ms',
})

export type GenerationOutcome = 'success' | 'cancelled' | 'error'

/**
 * One model call: a span, token counts, and its outcome. Call `usage` for each
 * step the model answered and `finish` once it ends; a second `finish` does
 * nothing, so every span ends exactly once. Neither the prompt nor the reply
 * is recorded, because both are a reader's text.
 */
export function generationTelemetry(
  useCase: string,
  model: string,
  parent?: Context
) {
  const attributes = {
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.request.model': model,
    'app.gen_ai.use_case': useCase,
  }
  const started = performance.now()
  let span: Span | undefined = tracer.startSpan(
    'ai.generate',
    { attributes },
    parent
  )

  return {
    /** What one step used. Cache reads and writes count as input. */
    usage(usage: LanguageModelUsage) {
      inputTokens.add(usage.inputTokens ?? 0, attributes)
      outputTokens.add(usage.outputTokens ?? 0, attributes)
    },
    finish(outcome: GenerationOutcome) {
      if (!span) return
      span.setAttribute('outcome', outcome)
      if (outcome === 'error') span.setStatus({ code: SpanStatusCode.ERROR })
      logger.emit({
        context: trace.setSpan(context.active(), span),
        severityNumber:
          outcome === 'error' ? SeverityNumber.WARN : SeverityNumber.INFO,
        severityText: outcome === 'error' ? 'WARN' : 'INFO',
        body: 'AI generation completed',
        attributes: { ...attributes, outcome },
      })
      generations.add(1, { ...attributes, outcome })
      generationDuration.record(performance.now() - started, {
        ...attributes,
        outcome,
      })
      span.end()
      span = undefined
    },
  }
}

/** The provider's error code tells an expired key from a bad reply. Its message may quote anything. */
export function logGenerationFailure(useCase: string, code?: string) {
  logger.emit({
    severityNumber: SeverityNumber.WARN,
    severityText: 'WARN',
    body: 'AI provider returned an error',
    attributes: {
      'app.gen_ai.use_case': useCase,
      'error.type': code ?? 'unknown',
    },
  })
}

/** Settling a run's credits failed; the hold frees itself after ten minutes. */
export function logCreditsFailure(useCase: string) {
  logger.emit({
    severityNumber: SeverityNumber.WARN,
    severityText: 'WARN',
    body: 'AI credits could not be settled',
    attributes: { 'app.gen_ai.use_case': useCase },
  })
}

export function logResultWarning(body: string, useCase: string) {
  logger.emit({
    severityNumber: SeverityNumber.WARN,
    severityText: 'WARN',
    body,
    attributes: { 'app.gen_ai.use_case': useCase, outcome: 'error' },
  })
}

export type ResultOutcome =
  | 'cache_hit'
  | 'generated'
  | 'cancelled'
  | 'error'
  /** The reader had less than a credit left, so nothing ran. */
  | 'no_credits'
export type ResultCache = 'hit' | 'miss' | 'bypass'

/**
 * One request for a result, whether it was replayed or written. Declare it
 * with `using` in the generator serving the result: it then closes when the
 * stream ends, fails, or the reader leaves mid-stream, and that last case
 * keeps the default outcome of `cancelled`.
 */
export function resultTelemetry(
  useCase: string,
  attributes: Record<string, string | number> = {}
) {
  const span = tracer.startSpan('ai.result', {
    attributes: { 'app.gen_ai.use_case': useCase, ...attributes },
  })
  const started = performance.now()
  const state = {
    outcome: 'cancelled' as ResultOutcome,
    cache: 'miss' as ResultCache,
    parent: trace.setSpan(context.active(), span),
    [Symbol.dispose]() {
      const { outcome, cache } = state
      const labels = { 'app.gen_ai.use_case': useCase, outcome, cache }
      span.setAttribute('outcome', outcome)
      span.setAttribute('cache', cache)
      if (outcome === 'error') span.setStatus({ code: SpanStatusCode.ERROR })
      results.add(1, labels)
      resultDuration.record(performance.now() - started, labels)
      logger.emit({
        context: state.parent,
        severityNumber:
          outcome === 'error' ? SeverityNumber.WARN : SeverityNumber.INFO,
        severityText: outcome === 'error' ? 'WARN' : 'INFO',
        body: 'AI result finished',
        attributes: labels,
      })
      span.end()
    },
  }
  return state
}
