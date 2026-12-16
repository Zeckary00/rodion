import { useQuery } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type InputHTMLAttributes } from 'react'

import { api, errorMessage } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { Logo } from '../components/Logo'
import { t } from '../i18n/fr'

export function LoginPage() {
  const { login, register, expired } = useAuth()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (name: string) => (form.get(name) as string | null) ?? ''
    setBusy(true)
    setError(null)
    try {
      if (creating) await register(value('email'), value('password'), value('invite'))
      else await login(value('email'), value('password'))
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }
  const action = creating ? t.auth.signUp : t.auth.signIn

  return (
    <div className="scroll-area h-full">
      <div className="grid min-h-full lg:grid-cols-[1fr_1.1fr]">
        <section className="hidden flex-col justify-between bg-night p-12 text-white lg:flex">
          <p className="flex items-center gap-3 text-lg font-semibold">
            {/* The logo is dark, like this panel: a light tile keeps it visible. */}
            <span className="flex size-9 items-center justify-center rounded-lg bg-page">
              <Logo />
            </span>
            {t.app.name}
          </p>
          <div>
            <p className="max-w-md font-serif text-4xl leading-tight font-semibold">
              {t.app.tagline}
            </p>
            <ul className="mt-8 max-w-md space-y-3 leading-7 text-white/85">
              {t.auth.points.map((point) => (
                <li key={point} className="border-s-2 border-white/30 ps-4">
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <p className="max-w-md text-sm text-white/75">{t.app.disclaimer}</p>
        </section>
        <main className="flex flex-col items-center justify-center px-6 py-10">
          <form key={String(creating)} onSubmit={submit} className="w-full max-w-sm space-y-4">
            <p className="flex items-center gap-2.5 font-semibold lg:hidden">
              <Logo />
              {t.app.name}
            </p>
            <h1 className="text-2xl font-semibold">{action}</h1>
            {expired && !error && <p className="text-sm text-warn">{t.auth.expired}</p>}
            <Field
              label={t.auth.email}
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
            />
            <Field
              label={t.auth.password}
              name="password"
              type="password"
              required
              hint={creating ? t.auth.passwordHint : undefined}
              minLength={creating ? 10 : undefined}
              maxLength={128}
              autoComplete={creating ? 'new-password' : 'current-password'}
            />
            {creating && (
              <Field
                label={t.auth.invite}
                name="invite"
                autoComplete="off"
                hint={t.auth.inviteHint}
              />
            )}
            {error && (
              <p role="alert" className="text-sm text-fail">
                {error}
              </p>
            )}
            <button type="submit" className="btn w-full py-2.5" disabled={busy}>
              {action}
            </button>
            <button
              type="button"
              className="w-full text-sm text-brand underline underline-offset-2"
              onClick={() => {
                setError(null)
                setCreating(!creating)
              }}
            >
              {creating ? t.auth.toSignIn : t.auth.toSignUp}
            </button>
            <ApiStatus />
          </form>
        </main>
      </div>
    </div>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
}

function Field({ label, hint, ...input }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input id={id} className="field" aria-describedby={hint ? hintId : undefined} {...input} />
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-soft">
          {hint}
        </p>
      )}
    </div>
  )
}

function ApiStatus() {
  const { data } = useQuery({ queryKey: ['ready'], queryFn: api.ready, refetchInterval: 30_000 })
  const color = data === undefined ? 'bg-soft' : data ? 'bg-ok' : 'bg-fail'
  return (
    <p role="status" className="flex items-center justify-center gap-2 pt-2 text-xs text-soft">
      <span className={`size-2 rounded-full ${color}`} />
      {data === undefined ? t.app.apiChecking : data ? t.app.apiUp : t.app.apiDown}
    </p>
  )
}
