'use client'

/**
 * Segundo fator com app autenticador (TOTP), hoje só na conta de suporte, que vê todos os espaços.
 * Precisa do Identity Platform e do TOTP ligados no projeto (README, "Segundo fator").
 */
import {
  EmailAuthProvider, getMultiFactorResolver, multiFactor, reauthenticateWithCredential, TotpMultiFactorGenerator,
  type MultiFactorError, type MultiFactorResolver, type TotpSecret, type User,
} from 'firebase/auth'
import { PLATFORM_NAME } from './brand'
import { auth } from './firebase'

export type { MultiFactorResolver, TotpSecret }

const errorCode = (err: unknown) => (err as { code?: string } | null)?.code

/** O login com senha deu certo, mas falta o código do app. */
export function needsSecondFactor(err: unknown): MultiFactorResolver | null {
  return errorCode(err) === 'auth/multi-factor-auth-required' ? getMultiFactorResolver(auth, err as MultiFactorError) : null
}

/** Termina o login com o código de 6 números. */
export async function finishWithCode(resolver: MultiFactorResolver, code: string) {
  const hint = resolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID)
  if (!hint) throw new Error('Esta conta pede um segundo fator que o app não conhece. Fale com o desenvolvedor.')
  const result = await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code))
  return result.user
}

export function hasAuthenticator(user: User) {
  return multiFactor(user).enrolledFactors.some(f => f.factorId === TotpMultiFactorGenerator.FACTOR_ID)
}

/** Confirma a senha e gera a chave para o app autenticador. Nada muda na conta até finishAuthenticator. */
export async function startAuthenticator(user: User, password: string): Promise<{ secret: TotpSecret; link: string }> {
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password))
  const secret = await TotpMultiFactorGenerator.generateSecret(await multiFactor(user).getSession())
  return { secret, link: secret.generateQrCodeUrl(user.email ?? '', PLATFORM_NAME) }
}

/** Liga o app autenticador na conta: a partir daqui, o login pede o código. */
export async function finishAuthenticator(user: User, secret: TotpSecret, code: string) {
  await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret, code), 'App autenticador')
}
