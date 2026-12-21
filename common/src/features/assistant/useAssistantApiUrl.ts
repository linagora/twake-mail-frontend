import { useAppConfig } from '@common/config/AppConfigProvider'
import { useAuthService } from '@common/features/auth/AuthProvider'

/**
 * The Twake Harness of the deployment, or null when the user has no
 * assistant: none configured, or a sign-in by HTTP Basic, which has no bearer
 * token to give it.
 *
 * Used by: SearchAssistantCard
 */
export function useAssistantApiUrl(): string | null {
  const apiUrl = useAppConfig()?.assistantApiUrl ?? null
  return useAuthService().mode === 'oidc' ? apiUrl : null
}
