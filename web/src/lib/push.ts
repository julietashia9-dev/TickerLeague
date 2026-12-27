/** Web push for this device. The service only keeps the address the browser gives it. */
import { ask } from "./service";

export const canPush = () => "serviceWorker" in navigator && "PushManager" in window;
export async function current(): Promise<PushSubscription | null> {
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;
}
export async function turnOn(player: string, off: string[]): Promise<boolean> {
  if ((await Notification.requestPermission()) !== "granted") return false;
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const { key } = (await ask<{ key: string }>("push-key"))!;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  return !!(await ask("alerts", { player, endpoint, keys, off }));
}
export async function turnOff(player: string): Promise<void> {
  const sub = await current();
  if (!sub) return;
  await ask("alerts", { player, endpoint: sub.endpoint, keys: {}, stop: true });
  await sub.unsubscribe();
}
