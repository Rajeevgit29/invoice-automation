import { FormSelectCurrency } from "@/components/forms/select-currency"
import { Button } from "@/components/ui/button"
import { DEFAULT_CURRENCIES, DEFAULT_SETTINGS } from "@/models/defaults-data"
import { selfHostedGetStartedAction } from "../actions"

export default function SelfHostedSetupForm() {
  return (
    <form action={selfHostedGetStartedAction} className="flex flex-col items-center gap-8 pt-8">
      <FormSelectCurrency
        title="Default Currency"
        name="default_currency"
        defaultValue={DEFAULT_SETTINGS.find((s) => s.code === "default_currency")?.value ?? "INR"}
        currencies={DEFAULT_CURRENCIES}
      />
      <Button type="submit" className="w-auto p-6">
        Get Started
      </Button>
    </form>
  )
}
