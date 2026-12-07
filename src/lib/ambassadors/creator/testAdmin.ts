/** Chainable stand-in for the Supabase client used by the creator use-case tests. Test helper only. */
export type Result = { data: unknown; error: unknown }
export type Call = { table: string; method: string; args: unknown[] }

export function createFakeAdmin(answers: Result[]) {
  const calls: Call[] = []
  const queue = [...answers]
  const next = (): Result => queue.shift() ?? { data: null, error: null }
  const admin = {
    from(table: string) {
      const builder: Record<string, unknown> = {}
      for (const method of ['select', 'insert', 'update', 'upsert', 'eq', 'is', 'or', 'in', 'lte', 'order', 'limit']) {
        builder[method] = (...args: unknown[]) => {
          calls.push({ table, method, args })
          return builder
        }
      }
      builder.maybeSingle = async () => next()
      builder.single = async () => next()
      builder.then = (resolve: (value: Result) => unknown) => resolve(next())
      return builder
    },
  }
  return { admin: admin as never, calls, remaining: () => queue.length }
}
