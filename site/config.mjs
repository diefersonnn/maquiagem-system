/** O que muda sem mexer no texto da página. Nada aqui é segredo: tudo fica visível no site. */

/** Usuário do Instagram, sem @. Os botões "Chamar no direct" abrem a conversa com ele. */
export const INSTAGRAM = 'blush_ofc'

/** Endereço do app, para o botão "Entrar". Com o domínio, passa a ser https://app.<domínio> */
export const APP_URL = 'https://blush-system.vercel.app'

/** Endereço desta página, sem barra no fim. Sem ele, a imagem não aparece ao compartilhar o link. */
export const SITE_URL = ''

/**
 * Quem oferece o app. A lei do comércio eletrônico (Decreto 7.962/2013) manda mostrar estes dados no site.
 * São dados pessoais, e este repositório é público: preencha só nas variáveis de build da Cloudflare, nunca aqui.
 */
export const OWNER = {
  RESPONSAVEL_NOME: process.env.RESPONSAVEL_NOME ?? '',
  /** CPF ou CNPJ */
  RESPONSAVEL_DOCUMENTO: process.env.RESPONSAVEL_DOCUMENTO ?? '',
  RESPONSAVEL_ENDERECO: process.env.RESPONSAVEL_ENDERECO ?? '',
  RESPONSAVEL_EMAIL: process.env.RESPONSAVEL_EMAIL ?? '',
}
