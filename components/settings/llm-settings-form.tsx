"use client"

import { saveSettingsAction } from "@/app/(app)/settings/actions"
import { FormError } from "@/components/forms/error"
import { FormSelect, FormTextarea } from "@/components/forms/simple"
import { Button } from "@/components/ui/button"
import { DEFAULT_PREVIEW_FORMAT } from "@/lib/previews/format"
import { CircleCheckBig } from "lucide-react"
import { useActionState } from "react"

export default function LLMSettingsForm({ settings }: { settings: Record<string, string> }) {
  const [saveState, saveAction, pending] = useActionState(saveSettingsAction, null)

  return (
    <form action={saveAction} className="space-y-4">
      <div className="space-y-1">
        <FormSelect
          title="Analyze invoices automatically"
          name="auto_analyze"
          defaultValue={settings.auto_analyze || "true"}
          items={[
            { code: "true", name: "On: start right after upload" },
            { code: "false", name: "Off: wait for a click" },
          ]}
        />
      </div>

      <div className="space-y-1">
        <FormSelect
          title="Save verified invoices automatically"
          name="auto_save"
          defaultValue={settings.auto_save || "true"}
          items={[
            { code: "true", name: "On: save when every check passes" },
            { code: "false", name: "Off: a person approves every invoice" },
          ]}
        />
        <small className="text-muted-foreground">
          Invoices with missing details, an invalid GSTIN or totals that don&apos;t add up always wait for review.
        </small>
      </div>

      <FormSelect
        title="Image format for analysis"
        name="llm_attachment_format"
        defaultValue={settings.llm_attachment_format || DEFAULT_PREVIEW_FORMAT}
        items={[
          { code: "webp", name: "WebP (smallest)" },
          { code: "jpeg", name: "JPEG (most compatible)" },
          { code: "png", name: "PNG (best quality)" },
        ]}
      />

      <FormTextarea
        title="Instructions for reading invoices"
        name="prompt_analyse_new_file"
        defaultValue={settings.prompt_analyse_new_file}
        className="h-96"
      />

      <div className="flex flex-row items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save Settings"}
        </Button>
        {saveState?.success && (
          <p className="text-green-500 flex flex-row items-center gap-2">
            <CircleCheckBig />
            Saved!
          </p>
        )}
      </div>

      {saveState?.error && <FormError>{saveState.error}</FormError>}
    </form>
  )
}
