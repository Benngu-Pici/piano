import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { strings, t } from '@/content';
import { getCloudState, sendSignIn, signOut, subscribeCloud, syncNow } from '@/features/sync/cloud';
import { syncConfig } from '@/features/sync/config';
import { Button, Card } from '@/ui';
import { InputSourceSelect } from './InputSourceSelect';

const copy = strings.sync;

export function SettingsPage() {
  const cloud = useSyncExternalStore(subscribeCloud, getCloudState, getCloudState);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const account = cloud.session?.user.email;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSentTo('');
    setPending(true);
    try {
      const address = email.trim();
      await sendSignIn(address);
      setSentTo(address);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.error);
    } finally {
      setPending(false);
    }
  }

  async function logout() {
    setError('');
    setPending(true);
    try {
      await signOut();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.error);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-5">
      <h1 className="font-display text-heading font-bold">{strings.settings.title}</h1>
      <Card className="space-y-4">
        <h2 className="font-display text-xl font-semibold">{strings.inputSource.title}</h2>
        <InputSourceSelect />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-display text-xl font-semibold">{copy.title}</h2>
        {!syncConfig ? (
          <p className="text-fg-muted">
            Đồng bộ chưa được cấu hình cho bản này. Tiến độ được lưu trên thiết bị.
          </p>
        ) : cloud.phase === 'loading' ? (
          <p role="status">{strings.common.loading}</p>
        ) : account ? (
          <>
            <p className="break-words">{t(copy.signedInAs, { email: account })}</p>
            <p className="text-fg-muted" aria-live="polite">
              {cloud.phase === 'syncing'
                ? copy.syncing
                : cloud.phase === 'offline'
                  ? copy.offline
                  : cloud.lastSync
                    ? t(copy.syncedAt, {
                        time: new Date(cloud.lastSync).toLocaleTimeString('vi-VN'),
                      })
                    : 'Đồng bộ phiên học, câu trả lời, điểm yếu và thời lượng tập.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={cloud.phase === 'syncing' || cloud.phase === 'offline'}
                onClick={() => void syncNow()}
              >
                {copy.syncNow}
              </Button>
              <Button disabled={pending} variant="secondary" onClick={() => void logout()}>
                {copy.signOut}
              </Button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => void submit(event)}
            className="flex flex-col items-start gap-3"
          >
            <p className="text-fg-muted">
              Mở liên kết đăng nhập trên cùng trình duyệt đã yêu cầu email.
            </p>
            <label className="flex w-full max-w-sm flex-col gap-1.5">
              {copy.emailLabel}
              <input
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-11 rounded-md border border-border-strong bg-bg px-3 text-fg"
              />
            </label>
            <Button type="submit" disabled={pending}>
              {copy.sendLink}
            </Button>
            {sentTo && <p role="status">{t(copy.linkSent, { email: sentTo })}</p>}
          </form>
        )}
        {(error || cloud.error) && (
          <p role="alert" className="text-wrong-text">
            {t(copy.errorDetail, { error: error || cloud.error || '' })}
          </p>
        )}
      </Card>
    </section>
  );
}
