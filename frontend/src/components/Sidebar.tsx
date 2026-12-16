import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, useMatch, useNavigate } from 'react-router'

import { api, errorMessage } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { t } from '../i18n/fr'
import type { Conversation } from '../types/api'
import { Icon } from './Icon'
import { Logo } from './Logo'

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAuth()
  const { data, error } = useQuery({ queryKey: ['conversations'], queryFn: api.conversations })
  const [deleting, setDeleting] = useState<Conversation | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  // On narrow screens the list is a drawer: it takes the focus, and Escape closes it.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    closeButton.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [open, onClose])

  return (
    <>
      {open && <div className="fixed inset-0 z-10 bg-ink/30 md:hidden" onClick={onClose} />}
      <nav
        aria-label={t.sidebar.title}
        data-open={open}
        className={`slide fixed inset-y-0 start-0 z-20 flex w-72 max-w-[85vw] shrink-0 flex-col border-e border-rule bg-shelf md:visible md:static md:max-w-none md:translate-x-0 md:transition-none ${open ? 'translate-x-0 shadow-xl md:shadow-none' : 'invisible -translate-x-full rtl:translate-x-full'}`}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <span className="flex items-center gap-2.5 font-semibold">
            <Logo />
            {t.app.name}
          </span>
          <button
            ref={closeButton}
            type="button"
            className="icon-btn md:hidden"
            aria-label={t.sidebar.close}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <Link
          to="/"
          onClick={onClose}
          className="mx-3 my-2 flex items-center gap-2 rounded-md border border-rule bg-page px-3 py-2 text-sm font-medium hover:border-brand"
        >
          <Icon name="plus" />
          {t.sidebar.create}
        </Link>
        <ul className="scroll-area flex-1 space-y-0.5 px-3 py-2">
          {error && <li className="px-2 text-sm text-fail">{errorMessage(error)}</li>}
          {data?.length === 0 && <li className="px-2 text-sm text-soft">{t.sidebar.empty}</li>}
          {data?.map((conversation) => (
            <Item
              key={conversation.id}
              conversation={conversation}
              onOpen={onClose}
              onDelete={() => setDeleting(conversation)}
            />
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-rule px-4 py-3">
          <span className="min-w-0 flex-1 truncate text-sm text-soft" title={user?.email}>
            {user?.email}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={logout}
            aria-label={t.auth.signOut}
            title={t.auth.signOut}
          >
            <Icon name="exit" />
          </button>
        </div>
      </nav>
      {deleting && <DeleteDialog conversation={deleting} onClose={() => setDeleting(null)} />}
    </>
  )
}

interface ItemProps {
  conversation: Conversation
  onOpen: () => void
  onDelete: () => void
}

function Item({ conversation, onOpen, onDelete }: ItemProps) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState<string | null>(null)
  const rename = useMutation({
    mutationFn: (value: string) => api.renameConversation(conversation.id, value),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['conversations'] }),
        queryClient.invalidateQueries({ queryKey: ['conversation', conversation.id] }),
      ]),
  })
  const name = conversation.title || t.sidebar.untitled

  if (title !== null) {
    const submit = (event: FormEvent) => {
      event.preventDefault()
      const value = title.trim()
      if (value && value !== conversation.title) rename.mutate(value)
      setTitle(null)
    }
    return (
      <li>
        <form onSubmit={submit}>
          <input
            autoFocus
            className="field py-1.5 md:text-sm"
            aria-label={t.sidebar.renameLabel}
            maxLength={200}
            dir="auto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={submit}
            onKeyDown={(e) => e.key === 'Escape' && setTitle(null)}
          />
        </form>
      </li>
    )
  }
  return (
    <li className="group flex items-center rounded-md hover:bg-page has-[a[aria-current=page]]:bg-brand-wash">
      <NavLink
        to={`/c/${conversation.id}`}
        onClick={onOpen}
        dir="auto"
        className="min-w-0 flex-1 truncate rounded-md px-2.5 py-2 text-sm aria-[current=page]:font-medium"
      >
        {name}
      </NavLink>
      {/* With a mouse the actions appear on hover or focus, and the title has the whole width.
          A touch screen has no hover, so they stay visible there. */}
      <span className="flex pe-1 group-focus-within:flex group-hover:flex [@media(hover:hover)]:hidden">
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={`${t.sidebar.rename} : ${name}`}
          onClick={() => setTitle(conversation.title)}
        >
          <Icon name="edit" size={15} />
        </button>
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={`${t.sidebar.remove} : ${name}`}
          onClick={onDelete}
        >
          <Icon name="trash" size={15} />
        </button>
      </span>
    </li>
  )
}

interface DeleteDialogProps {
  conversation: Conversation
  onClose: () => void
}

function DeleteDialog({ conversation, onClose }: DeleteDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const shown = useMatch('/c/:id')?.params.id
  const remove = useMutation({
    mutationFn: () => api.deleteConversation(conversation.id),
    onSuccess: async () => {
      if (shown === conversation.id) await navigate('/')
      queryClient.removeQueries({ queryKey: ['conversation', conversation.id] })
      await queryClient.invalidateQueries({ queryKey: ['conversations'] })
      onClose()
    },
  })
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="delete-title"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg bg-page p-5 text-ink backdrop:bg-ink/40"
    >
      <h2 id="delete-title" className="font-semibold">
        {t.sidebar.confirmTitle}
      </h2>
      <p className="mt-1 truncate text-sm" dir="auto">
        {conversation.title}
      </p>
      <p className="mt-2 text-sm text-soft">{t.sidebar.confirmText}</p>
      {remove.error && (
        <p role="alert" className="mt-2 text-sm text-fail">
          {errorMessage(remove.error)}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-quiet" onClick={() => dialog.current?.close()}>
          {t.sidebar.cancel}
        </button>
        <button
          type="button"
          className="btn bg-fail hover:bg-fail/90"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          {t.sidebar.remove}
        </button>
      </div>
    </dialog>
  )
}
