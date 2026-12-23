import { errorProps, FieldError } from '@/components/ui/FieldError'
import { hasSite, PRIVACY_URL, TERMS_URL } from '@/lib/site'

/** Aceite dos termos, obrigatório para enviar o cadastro. */
export default function TermsCheck({ checked, onChange, error }: { checked: boolean; onChange: (checked: boolean) => void; error?: string }) {
  if (!hasSite) return <p role="alert" className="text-[15px] text-red-600 dark:text-red-400">O cadastro está fechado no momento.</p>
  const link = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">{label}</a>
  )
  return (
    <div className="flex items-start gap-3">
      <input
        id="signup-terms"
        type="checkbox"
        className="w-6 h-6 mt-0.5 shrink-0 accent-brand"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        {...errorProps('signup-terms', error)}
      />
      <div>
        <label htmlFor="signup-terms" className="text-[15px]">
          Tenho 18 anos ou mais, li e aceito os {link(TERMS_URL, 'termos de uso')} e a {link(PRIVACY_URL, 'política de privacidade')}.
        </label>
        <FieldError id="signup-terms">{error}</FieldError>
      </div>
    </div>
  )
}
