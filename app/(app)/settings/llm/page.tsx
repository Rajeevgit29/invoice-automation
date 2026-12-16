import LLMSettingsForm from "@/components/settings/llm-settings-form"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { getSettings } from "@/models/settings"

export default async function LlmSettingsPage() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Invoice processing"
        description="Choose what happens after an invoice is uploaded."
      />
      <div className="w-full max-w-2xl">
        <LLMSettingsForm settings={settings} />
      </div>
    </div>
  )
}
