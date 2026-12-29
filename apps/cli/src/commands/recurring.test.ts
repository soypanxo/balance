import { Command } from 'commander'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { payRecurringCharge, updateRecurringCharge } from '@balance/core'
import { registerRecurringCommand } from './recurring'

const active = { id: '00000000-0000-4000-8000-000000000001', name: 'PS Plus', is_active: true }
const disabled = { ...active, id: '00000000-0000-4000-8000-000000000002', is_active: false }
const charges = [
  disabled, active,
  { id: 'a', name: 'Music', is_active: true },
  { id: 'b', name: 'Music', is_active: true },
  { id: 'c', name: 'Archived', is_active: false },
]

vi.mock('../lib/client', () => ({ getAuthedClient: async () => ({}) }))
vi.mock('../lib/interactive', () => ({ isInteractive: () => false }))
vi.mock('../lib/exit', () => ({ fail: (message: string) => { throw new Error(message) } }))
vi.mock('@balance/core', () => ({
  listRecurringDetailed: async (_client: unknown, opts?: { includeInactive?: boolean }) =>
    charges.filter((c) => c.is_active || opts?.includeInactive),
  payRecurringCharge: vi.fn(async () => ({ status: 'charged' })),
  updateRecurringCharge: vi.fn(async () => ({})),
}))

async function run(...args: string[]) {
  const program = new Command()
  registerRecurringCommand(program)
  await program.parseAsync(['recurring', ...args, '--json'], { from: 'user' })
}

describe('recurring charge lookup', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockReturnValue(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('pays the active charge when a disabled charge has the same name', async () => {
    await run('pay', 'PS Plus')
    expect(payRecurringCharge).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ chargeId: active.id }))
  })

  it('keeps distinct active charges with the same name ambiguous', async () => {
    await expect(run('pay', 'music')).rejects.toThrow('Ambiguous')
    expect(payRecurringCharge).not.toHaveBeenCalled()
  })

  it('does not pay a disabled charge by name', async () => {
    await expect(run('pay', 'Archived')).rejects.toThrow('No recurring charge matches')
    expect(payRecurringCharge).not.toHaveBeenCalled()
  })

  it('still accepts an explicit UUID for a disabled charge', async () => {
    await run('pay', disabled.id)
    expect(payRecurringCharge).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ chargeId: disabled.id }))
  })

  it('can still reactivate a disabled charge by name', async () => {
    await run('edit', 'Archived', '--active')
    expect(updateRecurringCharge).toHaveBeenCalledWith(expect.anything(), 'c', { isActive: true })
  })
})
