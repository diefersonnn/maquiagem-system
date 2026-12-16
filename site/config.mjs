/** O que muda sem mexer no texto da página. Nada aqui é segredo: tudo fica visível no site. */

/** Usuário do Instagram, sem @. Os botões "Chamar no direct" abrem a conversa com ele. */
export const INSTAGRAM = 'blush_ofc'

/** Endereço do app, para o botão "Entrar", sem barra no fim. */
export const APP_URL = 'https://app.meubrush.com.br'

/** Endereço desta página, sem barra no fim. Sem ele, a imagem não aparece ao compartilhar o link. */
export const SITE_URL = 'https://meubrush.com.br'

/** Com o cadastro aberto, os botões levam a ele. Fechado, levam ao direct. Muda na variável de build da Cloudflare. */
export const SIGNUP_OPEN = process.env.CADASTRO_ABERTO === 'sim'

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
