import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatCustomPart, ChatMessageData, ChatPreferenceOption } from '../../../core/chat'
import ChatComposer from './ChatComposer.svelte'
import ChatMessage from './ChatMessage.svelte'
import ChatMessageAlternatives from './ChatMessageAlternatives.svelte'
import ChatMessageEditor from './ChatMessageEditor.svelte'
import ChatMessageList from './ChatMessageList.svelte'
import ChatPart from './ChatPart.svelte'
import ChatPreference from './ChatPreference.svelte'

const assistant = { id: 'assistant', name: 'Assistant', kind: 'assistant' } as const
const human = { id: 'me', name: 'Alex', kind: 'human' } as const
function message(id: string, overrides: Partial<ChatMessageData> = {}): ChatMessageData {
  return { id, actor: assistant, createdAt: '2026-08-02T15:00:00Z', status: 'complete',
    parts: [{ id: `${id}-text`, type: 'text', text: id }], ...overrides }
}

afterEach(() => vi.restoreAllMocks())

describe('Svelte chat composer', () => {
  it('marks highlighted spans behind the text without changing what is submitted', async () => {
    const onSubmit = vi.fn()
    const { container } = render(ChatComposer, { value: '/imagine a lighthouse', onValueChange: vi.fn(), onSubmit,
      inputHighlights: [{ start: 0, end: 8, tone: 'command' }, { start: 50, end: 60 }] })
    const mark = container.querySelector('[data-chat-composer-mirror] mark')
    expect(mark?.textContent).toBe('/imagine')
    expect(mark?.getAttribute('data-tone')).toBe('command')
    expect(container.querySelectorAll('[data-chat-composer-mirror] mark')).toHaveLength(1)
    expect(container.querySelector('[data-chat-composer-mirror]')?.getAttribute('aria-hidden')).toBe('true')
    await fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ text: '/imagine a lighthouse' }))
  })

  it('draws no mirror when nothing is highlighted', () => {
    const { container } = render(ChatComposer, { value: 'plain text', onValueChange: vi.fn(), onSubmit: vi.fn() })
    expect(container.querySelector('[data-chat-composer-mirror]')).toBeNull()
  })

  it('keeps model controls separate from submission and retains the host payload', async () => {
    const onSubmit = vi.fn()
    const chooseModel = vi.fn()
    const controls = createRawSnippet(() => ({
      render: () => '<button type="button">Choose model</button>',
      setup: (node) => { node.addEventListener('click', chooseModel); return () => node.removeEventListener('click', chooseModel) },
    }))
    const view = render(ChatComposer, {
      value: 'Keep my draft', appearance: 'agent', controls,
      onValueChange: vi.fn(), onSubmit, metadata: { conversationId: 'existing-thread' },
    })
    await fireEvent.click(screen.getByRole('button', { name: 'Choose model' }))
    expect(chooseModel).toHaveBeenCalledOnce()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox')).toHaveValue('Keep my draft')
    expect(view.container.querySelector('[data-appearance="agent"]')).not.toBeNull()
    await fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', shiftKey: true })
    expect(onSubmit).not.toHaveBeenCalled()
    await fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith({ text: 'Keep my draft', attachments: [], metadata: { conversationId: 'existing-thread' } })
  })

  it('submits a trimmed host payload on Enter, but not during IME composition', async () => {
    const onSubmit = vi.fn()
    const onValueChange = vi.fn()
    render(ChatComposer, { value: '  Hello Tint  ', onValueChange, onSubmit, metadata: { conversationId: 'c-1' } })
    const input = screen.getByRole('textbox')
    await fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, isComposing: true })
    expect(onSubmit).not.toHaveBeenCalled()
    await fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith({ text: 'Hello Tint', attachments: [], metadata: { conversationId: 'c-1' } })
  })

  it('preserves focus during submission and excludes in-flight uploads', async () => {
    const onSubmit = vi.fn()
    const base = { value: '', onValueChange: vi.fn(), onSubmit,
      attachments: [
        { id: 'ready', name: 'ready.pdf', mediaType: 'application/pdf', status: 'ready' as const },
        { id: 'busy', name: 'busy.pdf', mediaType: 'application/pdf', status: 'uploading' as const },
      ] }
    const view = render(ChatComposer, base)
    const input = screen.getByRole('textbox')
    input.focus()
    await fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(onSubmit).toHaveBeenCalledWith({ text: '', attachments: [base.attachments[0]], metadata: undefined })
    await view.rerender({ ...base, state: 'submitting' })
    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('readonly')
    expect(input).toHaveAttribute('aria-disabled', 'true')
  })

  it('can hold submission while leaving the draft editable', async () => {
    const onSubmit = vi.fn()
    render(ChatComposer, { value: 'Keep this draft', onValueChange: vi.fn(), onSubmit,
      submitDisabled: true, submitDisabledReason: 'Model is preparing' })
    const input = screen.getByRole('textbox')
    const send = screen.getByRole('button', { name: 'Send message' })
    expect(input).not.toHaveAttribute('readonly')
    expect(send).toBeDisabled()
    expect(send).toHaveAttribute('title', 'Model is preparing')
    await fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('exposes a dismissed host suggestion menu without an active descendant', async () => {
    const props = { value: '/open', onValueChange: vi.fn(), onSubmit: vi.fn(),
      inputListboxId: 'commands', inputExpanded: false }
    const view = render(ChatComposer, props)
    const input = screen.getByRole('combobox')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(input).not.toHaveAttribute('aria-activedescendant')
    await view.rerender({ ...props, inputExpanded: true, inputActiveOptionId: 'commands-open' })
    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', 'commands-open')
  })

  it('lets an anchored suggestion menu intercept Enter while exposing its active option', async () => {
    const onSubmit = vi.fn()
    const onInputKeydown = vi.fn((event: KeyboardEvent) => event.preventDefault())
    render(ChatComposer, { value: '/open', onValueChange: vi.fn(), onSubmit,
      onInputKeydown, inputListboxId: 'commands', inputActiveOptionId: 'commands-open' })
    const input = screen.getByRole('combobox')
    expect(input).toHaveAttribute('aria-controls', 'commands')
    expect(input).toHaveAttribute('aria-activedescendant', 'commands-open')
    await fireEvent.keyDown(input, { key: 'Enter' })
    expect(onInputKeydown).toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('Svelte chat parts and message', () => {
  it('renders GFM and strips unsafe links and raw HTML', () => {
    const view = render(ChatPart, { part: { id: 'm', type: 'text', format: 'markdown',
      text: '**Safe** [go](https://example.com) [bad](javascript:alert%281%29) <script>oops</script>' } })
    expect(screen.getByText('Safe')).toHaveTextContent('Safe')
    expect(screen.getByRole('link', { name: 'go' })).toHaveAttribute('rel', 'noreferrer noopener')
    expect(view.container.querySelector('script')).toBeNull()
    expect(view.container.innerHTML).not.toContain('javascript:')
  })

  it('isolates a custom renderer failure to its part', () => {
    const onRenderError = vi.fn()
    render(ChatPart, { part: { id: 'p', type: 'text', text: 'fallback' }, message: message('m'),
      renderPart: () => { throw new Error('broken renderer') }, onRenderError })
    expect(screen.getByRole('alert')).toHaveTextContent('could not be displayed')
    expect(onRenderError).toHaveBeenCalledWith(expect.objectContaining({ message: 'broken renderer' }))
  })

  it('reports approval decisions with message and part IDs, then locks when host changes status', async () => {
    const onToolApproval = vi.fn()
    const part = { id: 'p', type: 'approval' as const, approval: { id: 'a', title: 'Run tool', status: 'pending' as const, allowReason: true } }
    const view = render(ChatPart, { part, messageId: 'm', onToolApproval })
    await fireEvent.input(screen.getByRole('textbox', { name: 'Optional note' }), { target: { value: 'Looks safe' } })
    await fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(onToolApproval).toHaveBeenCalledWith({ messageId: 'm', partId: 'p', approvalId: 'a', approved: true, reason: 'Looks safe' })
    await view.rerender({ part: { ...part, approval: { ...part.approval, status: 'approved' } }, messageId: 'm', onToolApproval })
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })

  it('keeps reasoning off the message clipboard and shows only one retry', async () => {
    const clipboard = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } })
    render(ChatMessage, { message: message('m', { status: 'error', parts: [
      { id: 'r', type: 'reasoning', text: 'Internal chain of thought.' },
      { id: 't', type: 'text', text: 'The answer is 42.' },
      { id: 'c', type: 'code', code: 'print(42)' },
      { id: 'e', type: 'error', message: 'Stream failed.', recoverable: true },
    ] }) })
    await fireEvent.click(screen.getByRole('button', { name: 'Copy message' }))
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith('The answer is 42.\n\nprint(42)'))
    expect(screen.getAllByRole('button', { name: /retry/i })).toHaveLength(1)
  })
})

describe('Svelte chat list and preference', () => {
  it('navigates sparse saved alternatives with stable IDs', async () => {
    const onValueChange = vi.fn()
    const alternatives = [{ id: '0' }, { id: '2' }, { id: '3' }]
    const view = render(ChatMessageAlternatives, { alternatives, value: '2', onValueChange })
    expect(screen.getByRole('status')).toHaveTextContent('2 / 3')
    await fireEvent.click(screen.getByRole('button', { name: 'Previous saved response' }))
    expect(onValueChange).toHaveBeenCalledWith('0')
    await view.rerender({ alternatives, value: '0', onValueChange })
    expect(screen.getByRole('button', { name: 'Previous saved response' })).toBeDisabled()
  })

  it('keeps a controlled edit draft and exposes its error', async () => {
    const onSave = vi.fn(), onCancel = vi.fn(), onValueChange = vi.fn()
    render(ChatMessageEditor, { value: 'My draft', error: 'The message changed', onSave, onCancel, onValueChange })
    const input = screen.getByRole('textbox', { name: 'Edit message' })
    expect(input).toHaveAccessibleDescription('The message changed')
    await fireEvent.input(input, { target: { value: 'My next draft' } })
    expect(onValueChange).toHaveBeenCalledWith('My next draft')
    await fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true })
    expect(onSave).toHaveBeenCalledOnce()
    await fireEvent.keyDown(input, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('sends an edit with Enter only in send mode', async () => {
    const onSave = vi.fn()
    const props = { value: 'My draft', onSave, onCancel: vi.fn(), onValueChange: vi.fn() }
    const view = render(ChatMessageEditor, props)
    const input = screen.getByRole('textbox', { name: 'Edit message' })
    await fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSave).not.toHaveBeenCalled()
    await view.rerender({ ...props, mode: 'send' })
    await fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    await fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(onSave).not.toHaveBeenCalled()
    await fireEvent.keyDown(input, { key: 'Enter' })
    await fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('renders host footer controls beside a message and keeps their click intent', async () => {
    const onInspect = vi.fn()
    const renderMessageFooter = (item: ChatMessageData<ChatCustomPart>) => createRawSnippet(() => ({
      render: () => `<button type="button" aria-label="Inspect ${item.id}">Inspect</button>`,
      setup(element) {
        const button = element instanceof HTMLButtonElement ? element : element.querySelector('button')!
        button.addEventListener('click', onInspect)
        return () => button.removeEventListener('click', onInspect)
      },
    }))
    render(ChatMessageList, { messages: [message('one')], renderMessageFooter })
    const footer = screen.getByRole('button', { name: 'Inspect one' })
    expect(footer.closest('footer')).toContainElement(screen.getByRole('button', { name: 'Copy message' }))
    await fireEvent.click(footer)
    expect(onInspect).toHaveBeenCalledOnce()
  })

  it('announces completed remote turns without speaking the live log or the reader’s own messages', async () => {
    const view = render(ChatMessageList, { messages: [message('one')], currentActorId: 'me' })
    expect(screen.getByRole('log')).toHaveAttribute('aria-live', 'off')
    expect(view.container.querySelector('[aria-live="polite"]')).toHaveTextContent('Assistant finished responding')
    await view.rerender({ messages: [message('mine', { actor: human })], currentActorId: 'me' })
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toBe('')
  })

  it('moves focus between messages and leaves nested controls with Escape', async () => {
    render(ChatMessageList, { messages: [message('one'), message('two'), message('three')] })
    const items = screen.getByRole('log').querySelectorAll<HTMLElement>('[data-chat-message]')
    items[2]?.focus()
    await fireEvent.keyDown(items[2]!, { key: 'ArrowUp' })
    expect(items[1]).toHaveFocus()
    await fireEvent.keyDown(items[1]!, { key: 'Enter' })
    expect(items[1]!.querySelector('button')).toHaveFocus()
    await fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(items[1]).toHaveFocus()
  })

  it('leaves arrow keys inside a nested slider', async () => {
    const renderMessageFooter = () => createRawSnippet(() => ({
      render: () => '<div role="slider" tabindex="0" aria-label="Message volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div>',
    }))
    render(ChatMessageList, { messages: [message('one'), message('two')], renderMessageFooter })
    const sliders = screen.getAllByRole('slider', { name: 'Message volume' })
    sliders[1]!.focus()
    await fireEvent.keyDown(sliders[1]!, { key: 'ArrowUp' })
    expect(sliders[1]).toHaveFocus()
  })

  it('chooses a preference with a radio, while nested Copy stays independent', async () => {
    const options: ChatPreferenceOption[] = [
      { id: 'a', label: 'First', parts: [{ id: 'a-code', type: 'code', code: 'one()' }] },
      { id: 'b', label: 'Second', parts: [{ id: 'b-text', type: 'text', text: 'Two' }] },
    ]
    const onSelect = vi.fn()
    const view = render(ChatPreference, { options, onSelect })
    const radios = screen.getAllByRole('radio')
    await fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    expect(onSelect).not.toHaveBeenCalled()
    radios[0]?.focus()
    await fireEvent.keyDown(radios[0]!, { key: 'ArrowRight' })
    expect(radios[1]).toHaveFocus()
    await fireEvent.keyDown(radios[1]!, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith('b')
    await view.rerender({ options, onSelect, status: 'selected', selectedOptionId: 'b' })
    onSelect.mockClear()
    await fireEvent.click(radios[0]!)
    expect(onSelect).not.toHaveBeenCalled()
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
  })
})
