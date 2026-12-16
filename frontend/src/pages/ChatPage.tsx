import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router'

import { api, ApiError, errorMessage } from '../api/client'
import { Composer, type Draft } from '../components/Composer'
import { Icon } from '../components/Icon'
import { Sidebar } from '../components/Sidebar'
import { SourcePanel } from '../components/SourcePanel'
import { Thread } from '../components/Thread'
import { storedBefore } from '../hooks/turn'
import { useChat } from '../hooks/useChat'
import { t } from '../i18n/fr'
import type { Source, UploadAttachment } from '../types/api'

/** Serves "/" and "/c/:id": a new conversation keeps its stream when it gets its address. */
export function ChatPage() {
  const id = useMatch('/c/:id')?.params.id
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { turn, refused, failures, send, stop, dismiss } = useChat()
  const [menu, setMenu] = useState(false)
  const [opened, setOpened] = useState<{ source: Source; conversation?: string } | null>(null)
  const [example, setExample] = useState<Draft | null>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const conversation = useQuery({
    queryKey: ['conversation', id],
    queryFn: () => api.conversation(id!),
    enabled: id !== undefined,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  })
  const current = turn && turn.conversationId === id ? turn : null
  const stored = useMemo(
    () => storedBefore(conversation.data?.messages ?? [], current),
    [conversation.data, current],
  )
  const source = opened && opened.conversation === id ? opened.source : null

  const openSource = useCallback(
    (value: Source) => setOpened({ source: value, conversation: id }),
    [id],
  )
  const closeSource = useCallback(() => setOpened(null), [])
  const closeMenu = useCallback(() => setMenu(false), [])
  const draft = useMemo<Draft | null>(
    () => (refused?.question ? { text: refused.question, files: refused.attachments } : example),
    [refused, example],
  )

  const submit = async (text: string, files: UploadAttachment[]) => {
    setCreateError(null)
    let target = id
    if (!target) {
      setCreating(true)
      try {
        const created = await api.createConversation()
        target = created.id
        queryClient.setQueryData(['conversation', target], { ...created, messages: [] })
        await navigate(`/c/${target}`)
      } catch (error) {
        setCreateError(errorMessage(error))
        setExample({ text, files })
        setCreating(false)
        return
      }
    }
    const sent = send(target, text, files)
    setCreating(false)
    await sent
  }

  const missing = conversation.error instanceof ApiError && conversation.error.status === 404
  const problem = refused?.message ?? createError
  const empty = !current && (!id || (conversation.data !== undefined && stored.length === 0))
  const title = (id && (conversation.data?.title || current?.question)) || t.sidebar.create

  useEffect(() => {
    document.title = id ? `${title} · ${t.app.name}` : t.app.name
  }, [id, title])

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar open={menu} onClose={closeMenu} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-rule px-3 md:px-6">
          <button
            type="button"
            className="icon-btn md:hidden"
            aria-label={t.sidebar.open}
            onClick={() => setMenu(true)}
          >
            <Icon name="menu" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">
            {title}
          </h1>
          {id && (
            <Link
              to="/"
              className="icon-btn md:hidden"
              aria-label={t.sidebar.create}
              title={t.sidebar.create}
            >
              <Icon name="plus" />
            </Link>
          )}
        </header>
        {/* The gutter is kept on both blocks so that the text and the composer stay aligned
            whether or not a scrollbar is shown. */}
        <main data-scroller className="scroll-area flex-1 [scrollbar-gutter:stable]">
          {empty ? (
            <Welcome onPick={(text) => setExample({ text, files: [] })} />
          ) : missing ? (
            <div className="p-8 text-center">
              <p>{t.chat.notFound}</p>
              <Link to="/" className="mt-2 inline-block text-brand underline">
                {t.chat.back}
              </Link>
            </div>
          ) : conversation.error ? (
            <div role="alert" className="p-8 text-center">
              <p>{errorMessage(conversation.error)}</p>
              <button
                type="button"
                className="btn-quiet mt-3"
                onClick={() => conversation.refetch()}
              >
                {t.errors.retry}
              </button>
            </div>
          ) : conversation.isPending && !current ? (
            <p role="status" className="p-8 text-center text-sm text-soft">
              {t.chat.loading}
            </p>
          ) : (
            <Thread
              key={id}
              messages={stored}
              turn={current}
              failures={failures}
              onOpenSource={openSource}
              onRetry={submit}
            />
          )}
        </main>
        <div className="shrink-0 overflow-y-hidden pt-2 pb-3 [scrollbar-gutter:stable]">
          {problem && (
            <div className="mx-auto mb-2 w-full max-w-3xl px-4 sm:px-6">
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md bg-fail-wash px-3 py-2 text-sm text-fail"
              >
                <Icon name="warn" />
                <span className="flex-1">{problem}</span>
                <button
                  type="button"
                  className="icon-btn size-7 text-fail"
                  aria-label={t.errors.dismiss}
                  onClick={() => {
                    dismiss()
                    setCreateError(null)
                  }}
                >
                  <Icon name="close" size={15} />
                </button>
              </div>
            </div>
          )}
          <Composer draft={draft} busy={creating || turn !== null} onSend={submit} onStop={stop} />
          <p className="mx-auto mt-2 max-w-3xl px-4 text-center text-xs text-soft">
            {t.app.disclaimer}
          </p>
        </div>
      </div>
      {source && <SourcePanel source={source} onClose={closeSource} />}
    </div>
  )
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-4 py-10 sm:px-6">
      <h2 className="font-serif text-3xl font-semibold">{t.chat.heading}</h2>
      <p className="mt-3 max-w-xl leading-7 text-soft">{t.chat.intro}</p>
      <ul className="mt-6 divide-y divide-rule border-y border-rule">
        {t.chat.examples.map((text) => (
          <li key={text}>
            <button
              type="button"
              className="w-full px-1 py-3 text-start hover:underline hover:underline-offset-4"
              onClick={() => onPick(text)}
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
