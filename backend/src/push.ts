// Expo push notifications (https://docs.expo.dev/push-notifications/sending-notifications/).
// Android delivery goes through FCM, configured once in the Expo project.

export const isExpoToken = (t: unknown): t is string =>
  typeof t === "string" && /^Expo(nent)?PushToken\[[A-Za-z0-9_\-]{10,}\]$/.test(t)

export interface PushMessage {
  to: string
  title: string
  body: string
  data: Record<string, string | number>
}

export interface PushResult {
  ok: boolean
  /** The device uninstalled the app or revoked permission: stop sending to this token. */
  unregistered: boolean
  error?: string
}

export async function sendPush(messages: PushMessage[], fetchFn: typeof fetch = fetch): Promise<PushResult[]> {
  if (!messages.length) return []
  const r = await fetchFn("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(messages.map((m) => ({ ...m, sound: "default", channelId: "guard", priority: "high" }))),
    signal: AbortSignal.timeout(10000),
  })
  if (!r.ok) return messages.map(() => ({ ok: false, unregistered: false, error: `expo ${r.status}` }))
  const j: any = await r.json()
  return messages.map((_, i) => {
    const t = j?.data?.[i]
    if (t?.status === "ok") return { ok: true, unregistered: false }
    return { ok: false, unregistered: t?.details?.error === "DeviceNotRegistered", error: String(t?.message ?? "unknown") }
  })
}
