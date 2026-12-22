// /versao.json: a versão deste build. O app aberto compara com a dele para oferecer atualizar.
export const dynamic = 'force-static'

export function GET() {
  return Response.json({ version: process.env.NEXT_PUBLIC_APP_VERSION ?? '' })
}
