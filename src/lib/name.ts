// First name for a kiosk greeting ("Welcome back, Linh!"), with its first letter
// capitalised so a name typed in lower case ("nathan") still reads well.
export function greetingName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? ''
  if (!first) return fullName.trim()
  return first.charAt(0).toLocaleUpperCase() + first.slice(1)
}
