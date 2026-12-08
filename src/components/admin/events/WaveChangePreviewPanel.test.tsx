import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { useAdminEventWavesMock, axiosPostMock } = vi.hoisted(() => ({ useAdminEventWavesMock: vi.fn(), axiosPostMock: vi.fn() }))

vi.mock('@/app/api/axiosClient', () => ({ default: { post: axiosPostMock } }))

vi.mock('@/app/api/admin/events/eventsQueries', () => ({
  useAdminEventWaves: useAdminEventWavesMock,
}))

import { WaveChangePreviewPanel } from './WaveChangePreviewPanel'
import type { EventParticipantRow } from '@/app/api/admin/events/participantsQueries'

const participant = (departureMode: 'wave' | 'fixed'): EventParticipantRow => ({
  id: 'registration-1',
  participant: { name: 'Ada', email: 'ada@example.com', accountStatus: 'claimed' },
  registration: { claimStatus: null, approvalStatus: 'approved', checkedIn: false, createdAt: '2026-09-15T10:00:00Z' },
  ticket: { id: 'ticket-1', name: 'Trail', operations: { status: 'configured', departureMode } },
  departure: { startTime: '2026-09-20T12:10:00Z', waveIndex: departureMode === 'wave' ? 2 : null },
  group: null,
  extras: { flexible: false, promo: null, upsells: [] },
  payment: null,
})

describe('WaveChangePreviewPanel', () => {
  beforeEach(() => useAdminEventWavesMock.mockReturnValue({ data: [], isLoading: false }))

  it('explains that a ticket without wave management has no SAS action', () => {
    render(<WaveChangePreviewPanel eventId="event-1" participant={participant('fixed')} />)

    expect(screen.getByText('Ce billet ne permet pas de modifier le départ par SAS.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prévisualiser' })).not.toBeInTheDocument()
  })

  it('offers target SAS choices when the ticket enables wave management', () => {
    useAdminEventWavesMock.mockReturnValue({
      data: [{ wave_index: 4, start_time: '2026-09-20T12:30:00Z', capacity: 50, assigned_count: 12, is_closed: false }],
      isLoading: false,
    })

    render(<WaveChangePreviewPanel eventId="event-1" participant={participant('wave')} />)

    expect(screen.getByRole('combobox', { name: 'SAS cible' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Prévisualiser' })).toBeInTheDocument()
    expect(screen.getByText('Lecture seule : aucune inscription ni capacité ne sera modifiée avant votre confirmation.')).toBeInTheDocument()
  })
})

describe('WaveChangePreviewPanel confirmation', () => {
  const waves = [{ wave_index: 7, start_time: '2027-04-24T11:00:00Z', capacity: 50, assigned_count: 16, is_closed: false }]
  const preview = (allowed: boolean) => ({
    preview: {
      allowed,
      registration: { id: 'registration-1', eventId: 'event-1', ticketId: 'ticket-1', departureMode: 'wave', currentWaveIndex: 2, currentStartTime: '2026-09-20T12:10:00Z' },
      target: { waveIndex: 7, startTime: '2027-04-24T11:00:00Z', capacity: 50, assignedCount: 16, remainingCapacity: 34, isClosed: false },
      impacts: { departure: 'changed', group: 'none', waveCounters: 'would_refresh' },
      warnings: [],
      blockers: allowed ? [] : ['La SAS cible est pleine.'],
    },
  })

  const openPreview = async (allowed: boolean) => {
    useAdminEventWavesMock.mockReturnValue({ data: waves, isLoading: false })
    axiosPostMock.mockResolvedValueOnce({ data: preview(allowed) })
    const onConfirmed = vi.fn()
    render(<WaveChangePreviewPanel eventId="event-1" participant={participant('wave')} onConfirmed={onConfirmed} />)
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'SAS cible' }), { key: 'Enter' })
    fireEvent.click(await screen.findByRole('option', { name: /SAS 7/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Prévisualiser' }))
    await screen.findByText('Départ cible')
    return onConfirmed
  }

  it('requires a reason before the confirm button is enabled, then posts the command', async () => {
    const onConfirmed = await openPreview(true)
    const confirmButton = screen.getByRole('button', { name: /Confirmer le passage en SAS 7/ })
    expect(confirmButton).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Motif (obligatoire)'), { target: { value: 'Demande du participant' } })
    expect(confirmButton).toBeEnabled()
    axiosPostMock.mockResolvedValueOnce({ status: 200, data: {} })
    fireEvent.click(confirmButton)

    await waitFor(() => expect(onConfirmed).toHaveBeenCalled())
    expect(axiosPostMock).toHaveBeenLastCalledWith(
      '/admin/events/event-1/participants/registration-1/change-wave/confirm',
      expect.objectContaining({ waveIndex: 7, reason: 'Demande du participant', expectedWaveIndex: 2 }),
    )
  })

  it('keeps confirmation disabled when the preview is blocked', async () => {
    await openPreview(false)
    expect(screen.getByRole('button', { name: /Confirmer le passage en SAS 7/ })).toBeDisabled()
    expect(screen.queryByLabelText('Motif (obligatoire)')).not.toBeInTheDocument()
  })
})
