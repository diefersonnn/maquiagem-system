'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { errorProps } from './FieldError'

/** Campo de senha com o botão de mostrar e esconder. */
export default function PasswordInput({ id, value, onChange, autoComplete, error }: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  error?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        className="input pr-12"
        value={value}
        onChange={e => onChange(e.target.value)}
        required
        {...errorProps(id, error)}
      />
      <button
        type="button"
        className="icon-btn absolute right-0 top-1/2 -translate-y-1/2"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  )
}
