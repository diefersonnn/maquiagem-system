import Redirect from '@/components/ui/Redirect'

/** O Estoque virou Compras, dentro do Caixa. */
export default function InventoryPage() {
  return <Redirect to="/financial?tab=compras" message="Compras agora ficam no Caixa…" />
}
