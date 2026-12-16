/** Links para o site (pasta site/), onde ficam os termos de uso e a política de privacidade. */
import { serverUrl } from './server'

const SITE_URL = serverUrl(process.env.NEXT_PUBLIC_SITE_URL)

/** Sem o endereço do site, ninguém consegue ler os termos: o cadastro fica fechado. */
export const hasSite = SITE_URL !== ''

export const TERMS_URL = `${SITE_URL}/termos`
export const PRIVACY_URL = `${SITE_URL}/privacidade`
