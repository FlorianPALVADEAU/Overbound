import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GroupMembers } from './GroupMembers'
import type { GroupMember } from '@/types/Group'

const member: GroupMember = { id: 'm1', profile_id: 'u1', role: 'captain', joined_at: '2026-01-01', first_name: 'Marine', last_name: 'Datin', email: null }
const props = { members: [member], currentUserId: 'u1', isCaptain: true, busy: false, onDelegate: vi.fn() }

describe('GroupMembers guest tickets', () => {
  it('shows the guests without account with their masked email and buyer', () => {
    render(<GroupMembers {...props} guestTickets={[{ registration_id: 'r2', masked_email: 'da***@free.fr', owner_profile_id: 'u1', bib_number: 105 }]} />)
    expect(screen.getByText('Invités sans compte')).toBeInTheDocument()
    expect(screen.getByText('da***@free.fr')).toBeInTheDocument()
    expect(screen.getByText(/Billet pris par/)).toHaveTextContent('Marine')
  })

  it('hides the section when there is no guest ticket', () => {
    render(<GroupMembers {...props} guestTickets={[]} />)
    expect(screen.queryByText('Invités sans compte')).not.toBeInTheDocument()
  })
})
