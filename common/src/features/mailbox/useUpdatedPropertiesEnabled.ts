import { useAppConfig } from '@common/config/AppConfigProvider'

/** `JMAP_UPDATED_PROPERTIES_ENABLED`, on by default */
export function useUpdatedPropertiesEnabled(): boolean {
  return useAppConfig()?.jmapUpdatedPropertiesEnabled ?? true
}
