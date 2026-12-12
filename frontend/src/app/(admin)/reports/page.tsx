import Redirect from '@/components/ui/Redirect'

/** Os Relatórios viraram o Resumo, dentro do Caixa. */
export default function ReportsPage() {
  return <Redirect to="/financial?tab=resumo" message="Relatórios agora ficam no Caixa › Resumo…" />
}
