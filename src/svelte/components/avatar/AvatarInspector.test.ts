import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import AvatarInspector from './AvatarInspector.svelte'

const info = { expressions: ['aa', 'happy', 'jawOpen'], springGroups: ['hair', 'skirt'], joints: 20, colliders: 4 }

describe('AvatarInspector', () => {
  it('asks for a model before offering model controls', () => {
    render(AvatarInspector, { info: null, inspection: {}, onInspectionChange: vi.fn(), framing: 'full', onFramingChange: vi.fn() })
    expect(screen.getByText('Load a model to inspect it.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Expressions' })).not.toBeInTheDocument()
  })

  it('changes framing, view and light, and reports pressed states', async () => {
    const onFramingChange = vi.fn()
    const onInspectionChange = vi.fn()
    render(AvatarInspector, { info, inspection: { lighting: 'neutral', view: 90 }, onInspectionChange, framing: 'bust', onFramingChange })
    expect(screen.getByRole('button', { name: 'bust' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'side' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'neutral' })).toHaveAttribute('aria-pressed', 'true')
    await fireEvent.click(screen.getByRole('button', { name: 'portrait' }))
    expect(onFramingChange).toHaveBeenCalledWith('portrait')
    await fireEvent.click(screen.getByRole('button', { name: 'back' }))
    expect(onInspectionChange).toHaveBeenLastCalledWith({ lighting: 'neutral', view: 180 })
    await fireEvent.click(screen.getByRole('button', { name: 'broadcast' }))
    expect(onInspectionChange).toHaveBeenLastCalledWith({ lighting: 'broadcast', view: 90 })
  })

  it('pins expressions and scales spring groups the model offers', async () => {
    const onInspectionChange = vi.fn()
    render(AvatarInspector, { info, inspection: {}, onInspectionChange, framing: 'full', onFramingChange: vi.fn() })
    expect(screen.getByText('3 expressions · 20 spring joints · 4 colliders')).toBeInTheDocument()
    await fireEvent.input(screen.getByLabelText('jawOpen'), { target: { value: '0.5' } })
    expect(onInspectionChange).toHaveBeenLastCalledWith({ expressions: { jawOpen: 0.5 } })
    await fireEvent.input(screen.getByLabelText('skirt response'), { target: { value: '1.5' } })
    expect(onInspectionChange).toHaveBeenLastCalledWith({ springResponse: { skirt: 1.5 } })
    await fireEvent.click(screen.getByLabelText('Wireframe'))
    expect(onInspectionChange).toHaveBeenLastCalledWith({ wireframe: true })
  })
})
